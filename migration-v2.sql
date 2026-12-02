-- NOVA CONNECT v2 migration
-- নিরাপদ (non-destructive): কোনো টেবিল/ডেটা মোছে না। বারবার চালালেও সমস্যা নেই।
-- শুধু NOVA CONNECT-এর নিজের Supabase project-এর SQL Editor-এ চালাও।

create extension if not exists pgcrypto;

-- 1) device_rooms: আগের টেবিল থাকলে কলাম যোগ হবে, না থাকলে তৈরি হবে
create table if not exists public.device_rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.device_rooms alter column owner_id set default auth.uid();
alter table public.device_rooms add column if not exists room_code text;
alter table public.device_rooms add column if not exists owner_device_id text;
alter table public.device_rooms add column if not exists owner_device_name text;
alter table public.device_rooms add column if not exists join_expires_at timestamptz not null default (now() + interval '15 minutes');
alter table public.device_rooms add column if not exists expires_at timestamptz not null default (now() + interval '24 hours');

-- পুরোনো row-তে room_code না থাকলে বসিয়ে দাও (আগের ভুল "missing room_code" ঠিক করতে)
update public.device_rooms
   set room_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
 where room_code is null;
create unique index if not exists device_rooms_room_code_key on public.device_rooms (room_code);
create index if not exists device_rooms_owner_idx on public.device_rooms (owner_id);

-- 2) device_room_members: কে কোন room-এ আছে, অনুমোদিত কি না
create table if not exists public.device_room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.device_rooms(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id text not null,
  device_name text not null default 'Device',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (room_id, device_id)
);

-- 3) Helper function (RLS-এ recursion এড়াতে SECURITY DEFINER)
create or replace function public.nova_is_owner(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.device_rooms r where r.id = p_room and r.owner_id = auth.uid());
$$;

create or replace function public.nova_is_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.device_room_members m where m.room_id = p_room and m.user_id = auth.uid());
$$;

-- Realtime channel access: topic = nova:<room uuid>:lobby | nova:<room uuid>:sig
--  lobby: owner + pending/approved member   (approval বার্তা)
--  sig  : owner + approved member           (WebRTC offer/answer/ICE)
create or replace function public.nova_topic_allowed(p_topic text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_room uuid;
  v_kind text;
begin
  if p_topic !~ '^nova:[0-9a-fA-F-]{36}:(lobby|sig)$' then
    return false;
  end if;
  v_room := substring(p_topic from 6 for 36)::uuid;
  v_kind := split_part(p_topic, ':', 3);

  if not exists (select 1 from public.device_rooms r where r.id = v_room and r.expires_at > now()) then
    return false;
  end if;
  if public.nova_is_owner(v_room) then
    return true;
  end if;
  if v_kind = 'sig' then
    return exists (select 1 from public.device_room_members m
                    where m.room_id = v_room and m.user_id = auth.uid() and m.status = 'approved');
  end if;
  return exists (select 1 from public.device_room_members m
                  where m.room_id = v_room and m.user_id = auth.uid() and m.status in ('pending','approved'));
end;
$$;

-- 4) Join RPC: অন্য ডিভাইস শুধু pairing code দিয়ে request পাঠাতে পারে
create or replace function public.join_room(p_code text, p_device_id text, p_device_name text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_room public.device_rooms%rowtype;
  v_member public.device_room_members%rowtype;
  v_status text;
  v_name text := left(coalesce(nullif(trim(p_device_name), ''), 'Device'), 40);
  v_dev text := left(coalesce(p_device_id, ''), 64);
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if length(v_dev) < 8 then raise exception 'bad_device'; end if;

  select * into v_room from public.device_rooms
   where room_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
     and expires_at > now();
  if not found then raise exception 'room_not_found'; end if;

  select * into v_member from public.device_room_members
   where room_id = v_room.id and device_id = v_dev;

  if found and v_member.user_id = auth.uid() then
    -- আগে থেকেই আছে: reconnect (join সময় শেষ হলেও approved হলে চলবে)
    v_status := v_member.status;
    if v_status = 'pending' and v_room.join_expires_at <= now() then raise exception 'room_not_found'; end if;
    update public.device_room_members set device_name = v_name where id = v_member.id;
  else
    if v_room.join_expires_at <= now() then raise exception 'room_not_found'; end if;
    v_status := case when v_room.owner_id = auth.uid() then 'approved' else 'pending' end;
    insert into public.device_room_members (room_id, user_id, device_id, device_name, status)
    values (v_room.id, auth.uid(), v_dev, v_name, v_status)
    on conflict (room_id, device_id)
    do update set user_id = auth.uid(), device_name = v_name, status = v_status;
  end if;

  return json_build_object(
    'room_id', v_room.id,
    'status', v_status,
    'expires_at', v_room.expires_at,
    'owner_device_name', v_room.owner_device_name
  );
end;
$$;

-- 5) পুরোনো room পরিষ্কার (শুধু মেয়াদোত্তীর্ণ)
create or replace function public.nova_cleanup_expired()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.device_rooms where expires_at < now() - interval '1 hour';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- 6) RLS
alter table public.device_rooms enable row level security;
alter table public.device_room_members enable row level security;

drop policy if exists "rooms_select" on public.device_rooms;
drop policy if exists "rooms_insert" on public.device_rooms;
drop policy if exists "rooms_update" on public.device_rooms;
drop policy if exists "rooms_delete" on public.device_rooms;
create policy "rooms_select" on public.device_rooms for select to authenticated
  using (owner_id = auth.uid() or public.nova_is_member(id));
create policy "rooms_insert" on public.device_rooms for insert to authenticated
  with check (owner_id = auth.uid());
create policy "rooms_update" on public.device_rooms for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "rooms_delete" on public.device_rooms for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "members_select" on public.device_room_members;
drop policy if exists "members_update" on public.device_room_members;
drop policy if exists "members_delete" on public.device_room_members;
create policy "members_select" on public.device_room_members for select to authenticated
  using (user_id = auth.uid() or public.nova_is_owner(room_id));
create policy "members_update" on public.device_room_members for update to authenticated
  using (public.nova_is_owner(room_id)) with check (public.nova_is_owner(room_id));
create policy "members_delete" on public.device_room_members for delete to authenticated
  using (user_id = auth.uid() or public.nova_is_owner(room_id));
-- INSERT policy ইচ্ছে করে নেই: member যোগ হয় শুধু join_room() দিয়ে।

-- 7) Table grants (anon-কে কিছু নয়)
revoke all on public.device_rooms, public.device_room_members from anon;
grant select, insert, update, delete on public.device_rooms to authenticated;
grant select, update, delete on public.device_room_members to authenticated;
revoke all on function public.join_room(text, text, text) from public, anon;
revoke all on function public.nova_cleanup_expired() from public, anon;
grant execute on function public.join_room(text, text, text) to authenticated;
grant execute on function public.nova_cleanup_expired() to authenticated;
grant execute on function public.nova_topic_allowed(text) to authenticated;
grant execute on function public.nova_is_owner(uuid), public.nova_is_member(uuid) to authenticated;

-- 8) Realtime private channel policies (CHANNEL_ERROR-এর মূল কারণ ছিল এগুলো না থাকা)
drop policy if exists "nova_realtime_receive" on realtime.messages;
drop policy if exists "nova_realtime_send" on realtime.messages;
create policy "nova_realtime_receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.nova_topic_allowed(realtime.topic()));
create policy "nova_realtime_send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and public.nova_topic_allowed(realtime.topic()));
