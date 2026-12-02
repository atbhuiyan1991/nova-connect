-- NOVA CONNECT Security Upgrade v2.2 — single active peer lease
-- Additive migration. Run after migration-v2.sql and migration-v2.1-security.sql.
-- Does not delete rooms, members, or pairing history.

create table if not exists public.nova_active_peers (
  room_id uuid primary key references public.device_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  session_id text not null,
  claimed_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 seconds')
);

alter table public.nova_active_peers enable row level security;
revoke all on public.nova_active_peers from anon, authenticated;
grant select on public.nova_active_peers to authenticated;

drop policy if exists "nova_active_peer_select" on public.nova_active_peers;
create policy "nova_active_peer_select" on public.nova_active_peers
  for select to authenticated
  using (
    exists (select 1 from public.device_rooms r
      where r.id = room_id and r.owner_id = auth.uid())
    or user_id = auth.uid()
  );

create or replace function public.nova_claim_peer(
  p_room uuid, p_device_id text, p_session_id text
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_member public.device_room_members%rowtype;
  v_room public.device_rooms%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(length(p_device_id),0) < 8 or coalesce(length(p_device_id),0) > 64
     or coalesce(length(p_session_id),0) < 16 or coalesce(length(p_session_id),0) > 128 then
    raise exception 'bad_peer_identity';
  end if;

  select * into v_room from public.device_rooms
   where id = p_room and expires_at > now();
  if not found then return json_build_object('error','room_not_found'); end if;

  select * into v_member from public.device_room_members
   where room_id = p_room and device_id = p_device_id and user_id = auth.uid()
     and status = 'approved';
  if not found then return json_build_object('error','peer_not_approved'); end if;

  insert into public.nova_active_peers(room_id,user_id,device_id,session_id,claimed_at,expires_at)
  values (p_room,auth.uid(),p_device_id,p_session_id,now(),now()+interval '90 seconds')
  on conflict (room_id) do update
    set user_id = excluded.user_id,
        device_id = excluded.device_id,
        session_id = excluded.session_id,
        claimed_at = now(),
        expires_at = now()+interval '90 seconds';

  return json_build_object('ok',true,'session_id',p_session_id);
end;
$$;

create or replace function public.nova_reclaim_peer(
  p_room uuid, p_device_id text, p_session_id text
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_member public.device_room_members%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(length(p_device_id),0) < 8 or coalesce(length(p_device_id),0) > 64
     or coalesce(length(p_session_id),0) < 16 or coalesce(length(p_session_id),0) > 128 then
    raise exception 'bad_peer_identity';
  end if;

  select * into v_member from public.device_room_members
   where room_id = p_room and user_id = auth.uid()
     and device_id = p_device_id and status = 'approved';
  if not found then return false; end if;
  if not exists (select 1 from public.device_rooms where id = p_room and expires_at > now()) then
    return false;
  end if;

  insert into public.nova_active_peers(room_id,user_id,device_id,session_id,claimed_at,expires_at)
  values (p_room,auth.uid(),p_device_id,p_session_id,now(),now()+interval '90 seconds')
  on conflict (room_id) do update
    set user_id = excluded.user_id,
        device_id = excluded.device_id,
        session_id = excluded.session_id,
        claimed_at = now(),
        expires_at = now()+interval '90 seconds'
    where public.nova_active_peers.expires_at <= now()
       or public.nova_active_peers.device_id = p_device_id;
  return found;
end;
$$;

create or replace function public.nova_release_peer(
  p_room uuid, p_device_id text, p_session_id text
) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.nova_active_peers
   where room_id = p_room and user_id = auth.uid()
     and device_id = p_device_id and session_id = p_session_id;
  return found;
end;
$$;



create or replace function public.nova_renew_peer(
  p_room uuid, p_device_id text, p_session_id text
) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.nova_active_peers
     set expires_at = now() + interval '90 seconds'
   where room_id = p_room and user_id = auth.uid()
     and device_id = p_device_id and session_id = p_session_id
     and exists (
       select 1 from public.device_room_members m
        where m.room_id = p_room and m.user_id = auth.uid()
          and m.device_id = p_device_id and m.status = 'approved'
     );
  return found;
end;
$$;

create or replace function public.nova_revoke_peer(
  p_room uuid, p_device_id text
) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.device_rooms r
      where r.id = p_room and r.owner_id = auth.uid()) then
    raise exception 'not_room_owner';
  end if;
  delete from public.nova_active_peers
   where room_id = p_room and device_id = p_device_id;
  return found;
end;
$$;

create or replace function public.nova_topic_allowed(p_topic text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_room uuid;
  v_kind text;
begin
  if p_topic !~ '^nova:[0-9a-fA-F-]{36}:(lobby|sig)$' then return false; end if;
  v_room := substring(p_topic from 6 for 36)::uuid;
  v_kind := split_part(p_topic, ':', 3);

  if not exists (select 1 from public.device_rooms r
      where r.id = v_room and r.expires_at > now()) then return false; end if;
  if public.nova_is_owner(v_room) then return true; end if;

  if v_kind = 'sig' then
    return exists (
      select 1 from public.nova_active_peers p
      join public.device_room_members m
        on m.room_id = p.room_id and m.user_id = p.user_id
       and m.device_id = p.device_id and m.status = 'approved'
      where p.room_id = v_room and p.user_id = auth.uid()
        and p.expires_at > now()
    );
  end if;

  return exists (select 1 from public.device_room_members m
    where m.room_id = v_room and m.user_id = auth.uid()
      and m.status in ('pending','approved'));
end;
$$;

revoke all on function public.nova_claim_peer(uuid,text,text) from public, anon;
revoke all on function public.nova_release_peer(uuid,text,text) from public, anon;
revoke all on function public.nova_revoke_peer(uuid,text) from public, anon;
revoke all on function public.nova_renew_peer(uuid,text,text) from public, anon;
revoke all on function public.nova_reclaim_peer(uuid,text,text) from public, anon;
revoke all on function public.nova_topic_allowed(text) from public, anon;
grant execute on function public.nova_claim_peer(uuid,text,text) to authenticated;
grant execute on function public.nova_release_peer(uuid,text,text) to authenticated;
grant execute on function public.nova_revoke_peer(uuid,text) to authenticated;
grant execute on function public.nova_renew_peer(uuid,text,text) to authenticated;
grant execute on function public.nova_reclaim_peer(uuid,text,text) to authenticated;
grant execute on function public.nova_topic_allowed(text) to authenticated;

-- Verification after running:
-- select to_regclass('public.nova_active_peers');
-- select has_function_privilege('authenticated','public.nova_claim_peer(uuid,text,text)','EXECUTE') as claim_granted;
-- select has_function_privilege('authenticated','public.nova_release_peer(uuid,text,text)','EXECUTE') as release_granted;
-- select has_function_privilege('authenticated','public.nova_revoke_peer(uuid,text)','EXECUTE') as revoke_granted;
-- select has_function_privilege('authenticated','public.nova_renew_peer(uuid,text,text)','EXECUTE') as renew_granted;
-- select has_function_privilege('authenticated','public.nova_reclaim_peer(uuid,text,text)','EXECUTE') as reclaim_granted;
