-- NOVA CONNECT Security Upgrade v2.1 — Phase 1
-- Additive migration: does not drop tables or delete device/session data.
-- Run ONLY in the NOVA CONNECT Supabase project's SQL Editor after reviewing this file.
-- Protections: account-level pairing limit (10 attempts / rolling 15 minutes),
-- immutable device-ID ownership within a room, and audit records without raw codes.
-- Limitation: account-level only, not IP-level; add edge/WAF throttling for IP protection.

create table if not exists public.nova_pairing_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  outcome text not null check (outcome in ('success','room_not_found','identity_conflict','rate_limited'))
);
create index if not exists nova_pairing_attempts_user_time_idx
  on public.nova_pairing_attempts (user_id, attempted_at desc);
alter table public.nova_pairing_attempts enable row level security;
revoke all on public.nova_pairing_attempts from anon, authenticated;

create or replace function public.join_room(p_code text, p_device_id text, p_device_name text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_room public.device_rooms%rowtype;
  v_member public.device_room_members%rowtype;
  v_status text;
  v_name text := left(coalesce(nullif(trim(p_device_name), ''), 'Device'), 40);
  v_dev text := coalesce(p_device_id, '');
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_attempts integer;
  v_inserted integer;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if length(v_dev) < 8 or length(v_dev) > 64 then raise exception 'bad_device'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  select count(*)::integer into v_attempts
    from public.nova_pairing_attempts
   where user_id = v_uid and attempted_at > now() - interval '15 minutes';

  if v_attempts >= 10 then
    insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'rate_limited');
    return json_build_object('error', 'pair_rate_limited');
  end if;

  if length(v_code) <> 8 then
    insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'room_not_found');
    return json_build_object('error', 'room_not_found');
  end if;

  select * into v_room from public.device_rooms
   where room_code = v_code and expires_at > now() limit 1;

  if not found then
    insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'room_not_found');
    return json_build_object('error', 'room_not_found');
  end if;

  select * into v_member from public.device_room_members
   where room_id = v_room.id and device_id = v_dev;

  if found then
    if v_member.user_id <> v_uid then
      insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'identity_conflict');
      return json_build_object('error', 'device_identity_conflict');
    end if;
    v_status := v_member.status;
    if v_status = 'pending' and v_room.join_expires_at <= now() then
      insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'room_not_found');
      return json_build_object('error', 'room_not_found');
    end if;
    update public.device_room_members set device_name = v_name where id = v_member.id;
  else
    if v_room.join_expires_at <= now() then
      insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'room_not_found');
      return json_build_object('error', 'room_not_found');
    end if;
    v_status := case when v_room.owner_id = v_uid then 'approved' else 'pending' end;
    insert into public.device_room_members(room_id, user_id, device_id, device_name, status)
    values (v_room.id, v_uid, v_dev, v_name, v_status)
    on conflict (room_id, device_id) do nothing;
    get diagnostics v_inserted = row_count;

    if v_inserted = 0 then
      select * into v_member from public.device_room_members
       where room_id = v_room.id and device_id = v_dev;
      if not found or v_member.user_id <> v_uid then
        insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'identity_conflict');
        return json_build_object('error', 'device_identity_conflict');
      end if;
      v_status := v_member.status;
      update public.device_room_members set device_name = v_name where id = v_member.id;
    end if;
  end if;

  insert into public.nova_pairing_attempts(user_id, outcome) values (v_uid, 'success');
  if random() < 0.01 then
    delete from public.nova_pairing_attempts where attempted_at < now() - interval '30 days';
  end if;

  return json_build_object(
    'room_id', v_room.id,
    'status', v_status,
    'expires_at', v_room.expires_at,
    'owner_device_name', v_room.owner_device_name
  );
end;
$$;

revoke all on function public.join_room(text, text, text) from public, anon;
grant execute on function public.join_room(text, text, text) to authenticated;

-- Verification:
-- select to_regclass('public.nova_pairing_attempts');
-- select pg_get_functiondef('public.join_room(text,text,text)'::regprocedure);
