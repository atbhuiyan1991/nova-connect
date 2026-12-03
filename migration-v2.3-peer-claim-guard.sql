-- NOVA CONNECT Security Upgrade v2.3 — prevent active peer takeover
-- Additive migration. Run after v2.2 in the NOVA CONNECT Supabase project.
-- Fix: v2.2 nova_claim_peer() previously overwrote any live lease on conflict,
-- allowing another already-approved device to replace the active peer session.

create or replace function public.nova_claim_peer(
  p_room uuid, p_device_id text, p_session_id text
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_member public.device_room_members%rowtype;
  v_room public.device_rooms%rowtype;
  v_claimed integer;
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
   where room_id = p_room and device_id = p_device_id
     and user_id = auth.uid() and status = 'approved';
  if not found then return json_build_object('error','peer_not_approved'); end if;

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

  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return json_build_object('error','peer_already_active');
  end if;

  return json_build_object('ok',true,'session_id',p_session_id);
end;
$$;

revoke all on function public.nova_claim_peer(uuid,text,text) from public, anon;
grant execute on function public.nova_claim_peer(uuid,text,text) to authenticated;

-- Verification:
-- select pg_get_functiondef('public.nova_claim_peer(uuid,text,text)'::regprocedure);
-- Confirm conflict update has the expires_at <= now() OR same-device guard.
