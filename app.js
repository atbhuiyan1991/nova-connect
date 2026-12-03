/*
 * NOVA CONNECT v2 — main app
 * Auth (Supabase) → Pairing (rooms + approval) → Signaling (Realtime private channels)
 * → WebRTC DataChannel → Transfer engine (js/transfer.js)
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cfg = window.NOVA_CONFIG || {};
  const I18N = window.NovaI18n;
  const t = (k, v) => I18N.t(k, v);
  const VERSION = 'v2.3.0';

  // ------------------------------------------------------------------ storage
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nova.' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('nova.' + k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { localStorage.removeItem('nova.' + k); } catch (_) {} }
  };
  function guessName() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/CrOS/.test(ua)) return 'Chromebook';
    if (/Android/.test(ua)) return 'Android';
    return 'Browser';
  }
  let deviceId = store.get('deviceId');
  if (!deviceId) { deviceId = crypto.randomUUID(); store.set('deviceId', deviceId); }
  let deviceName = (store.get('deviceName') || guessName()).slice(0, 40);
  const bootId = crypto.randomUUID();

  // ------------------------------------------------------------------ log / history / toast
  const logs = [];
  function log(level, msg) {
    const line = `${new Date().toTimeString().slice(0, 8)} ${level.toUpperCase().padEnd(5)} ${String(msg).replace(/(Bearer\\s+)[^\\s]+/gi, '$1[redacted]').replace(/(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{20,})/g, '[redacted]')}`;
    logs.push(line); if (logs.length > 200) logs.shift();
    try { sessionStorage.setItem('nova.debugLog', logs.join('\n')); } catch (_) {}
    (level === 'error' ? console.error : console.log)('[nova]', line);
    const box = $('logBox'); if (box && !box.closest('.hidden')) box.textContent = logs.join('\n');
  }
  try { const prior = sessionStorage.getItem('nova.debugLog'); if (prior) logs.push(...prior.split('\n').slice(-150)); } catch (_) {}
  window.addEventListener('error', (e) => log('error', `Window error: ${e.message || 'unknown'} (${e.filename || 'script'}:${e.lineno || 0}:${e.colno || 0})`));
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; log('error', 'Unhandled promise rejection: ' + ((r && r.message) || String(r || 'unknown'))); });
  let historyItems = store.get('history', []);
  function addHistory(type, text) {
    historyItems.unshift({ type, text, at: Date.now() });
    historyItems = historyItems.slice(0, 60); store.set('history', historyItems); renderHistory();
  }
  function renderHistory() {
    const box = $('historyList'); box.textContent = '';
    $('historyEmpty').classList.toggle('hidden', historyItems.length > 0);
    for (const h of historyItems) {
      const row = el('div', 'item h-' + h.type);
      row.append(el('span', 'tag', t('hist.' + h.type)), el('span', 'grow', h.text), el('small', 'muted', new Date(h.at).toLocaleString(I18N.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })));
      box.append(row);
    }
  }
  let toastTimer;
  function toast(msg, isErr) {
    const n = $('toast'); n.textContent = msg; n.classList.toggle('error', !!isErr); n.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.add('hidden'), 4000);
  }
  function setMsg(id, text, isErr) { const n = $(id); if (!n) return; n.textContent = text || ''; n.classList.toggle('error', !!isErr); }
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  const fmtSize = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';

  // মানুষের পড়ার মতো error (raw তথ্য log-এ যায়, secret নয়)
  function explain(e) {
    const code = (e && e.code) || ''; const m = (e && e.message) || String(e);
    log('error', `${code ? '[' + code + '] ' : ''}${m}`);
    if (/room_not_found/.test(m)) return t('err.roomNotFound');
    if (/pair_rate_limited/.test(m)) return I18N.lang === 'bn' ? 'অনেকবার pairing চেষ্টা হয়েছে। ১৫ মিনিট অপেক্ষা করে আবার চেষ্টা করো।' : 'Too many pairing attempts. Wait 15 minutes and try again.';
    if (/device_identity_conflict/.test(m)) return I18N.lang === 'bn' ? 'এই ডিভাইস আইডি অন্য অ্যাকাউন্টে যুক্ত। নতুন pairing করার আগে সহায়তা নাও।' : 'This device ID is already bound to another account. Contact support before pairing again.';
    if (/peer_session_replaced/.test(m)) return I18N.lang === 'bn' ? 'অন্য ডিভাইস এখন সক্রিয়। এই ডিভাইসের পুরোনো সংযোগ আর ব্যবহার করা যাবে না।' : 'Another device is active. This device’s previous session is no longer valid.';
    if (/peer_session_missing_repair_pairing/.test(m)) return I18N.lang === 'bn' ? 'পুরোনো session-এর নিরাপদ পরিচয় পাওয়া যায়নি। নতুন pairing করো।' : 'The previous session identity is unavailable. Pair this device again.';
    if (/not_authenticated/.test(m)) return t('err.session');
    if (code === '42501' || /row-level security|permission denied/i.test(m)) return t('err.rls');
    if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204' || code === 'PGRST202' || /does not exist|schema cache|could not find/i.test(m)) return t('err.migration');
    if (/JWT|token/i.test(m)) return t('err.session');
    if (/Realtime/.test(m)) return t('err.realtime') + ' (' + m + ')';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return t('err.network');
    return m;
  }

  // ------------------------------------------------------------------ settings / theme / lang
  const settings = Object.assign({ lang: 'bn', theme: 'dark', notifyConn: true, notifyXfer: true }, store.get('settings', {}));
  function saveSettings() { store.set('settings', settings); }
  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    $('themeColorMeta').setAttribute('content', settings.theme === 'light' ? '#eef3fa' : '#08111f');
  }
  function applyLang() {
    I18N.setLang(settings.lang); I18N.apply();
    renderHistory(); setState(state, stateExtra); renderMembers(); updateNetworkInfo(); refreshHint();
    if (room) renderRoomBox(); renderReceived();
    for (const [, row] of rowEls) row._update && row._update();
  }

  // ------------------------------------------------------------------ views
  let currentView = 'home';
  function showView(v) {
    currentView = v;
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('hidden', s.id !== 'view-' + v));
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    if (v === 'activity') $('logBox').textContent = logs.join('\n');
    window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) showView(b.dataset.view); });

  // ------------------------------------------------------------------ online / network
  function updateNetworkInfo() {
    const on = navigator.onLine;
    $('netDot').classList.toggle('online', on); $('netText').textContent = on ? t('net.online') : t('net.offline');
    const c = navigator.connection;
    const parts = c ? [c.type, c.effectiveType, c.downlink ? c.downlink + ' Mbps' : ''].filter(Boolean) : [];
    $('stNetwork').textContent = on ? (parts.join(' · ') || t('net.online')) : t('net.offline');
  }

  // ------------------------------------------------------------------ Supabase init
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/PASTE_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY);
  let sb = null, user = null, appShown = false;

  // ------------------------------------------------------------------ connection state (UI)
  let state = 'idle', stateExtra = {};
  let lastConnectedAt = store.get('lastConnected', 0);
  function setState(s, extra) {
    state = s; stateExtra = extra || {};
    let label = t('state.' + s);
    if (s === 'reconnecting') label += ` (${stateExtra.attempt}/${MAX_ATTEMPTS})`;
    $('stConn').textContent = label;
    const pill = $('stConnPill');
    pill.textContent = t('pill.' + s); pill.className = 'pill' + (s === 'connected' ? ' green' : s === 'failed' ? ' danger' : s === 'reconnecting' || s === 'pending' ? ' warn' : '');
    $('beam').className = 'beam ' + s;
    const live = s === 'connected';
    $('fileInput').disabled = !live; $('sendClipBtn').disabled = !live;
    $('dropZone').classList.toggle('disabled', !live);
    $('disconnectBtn').disabled = !room;
    $('retryBanner').classList.toggle('hidden', !(s === 'failed' || s === 'reconnecting'));
    $('retryText').textContent = s === 'failed' ? t('home.failedHelp') : t('home.retrying', { s: Math.round((stateExtra.delay || 0) / 1000) });
    $('reconnectNowBtn').classList.toggle('hidden', s !== 'failed' && s !== 'reconnecting');
    $('stThisName').textContent = deviceName; $('stPeerName').textContent = peerName || '—';
    $('stLast').textContent = lastConnectedAt ? new Date(lastConnectedAt).toLocaleString(I18N.lang === 'bn' ? 'bn-BD' : 'en-GB') : '—';
    if (!live) $('stRoute').textContent = '—';
    $('resumeBtn').classList.toggle('hidden', !(!room && store.get('session') && appShown));
  }

  // ------------------------------------------------------------------ AUTH
  function showAuth() { $('viewAuth').classList.remove('hidden'); $('appRoot').classList.add('hidden'); appShown = false; }
  function showApp() {
    $('viewAuth').classList.add('hidden'); $('appRoot').classList.remove('hidden');
    $('userLabel').textContent = user && user.email || '';
    if (appShown) return; appShown = true;
    sb.rpc('nova_cleanup_expired').then(() => {}, () => {});
    setState('idle'); showView('home');
    if (pendingJoin) { $('joinCodeInput').value = pendingJoin; showView('devices'); const c = pendingJoin; pendingJoin = null; joinRoom(c); }
  }

  async function auth(kind) {
    const email = $('email').value.trim(), password = $('password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg('authMsg', t('auth.badEmail'), true);
    if (password.length < 8) return setMsg('authMsg', t('auth.badPassword'), true);
    $('signInBtn').disabled = $('signUpBtn').disabled = true; setMsg('authMsg', '…');
    try {
      if (kind === 'up') {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) throw error;
        setMsg('authMsg', data.session ? t('auth.created') : t('auth.confirm'));
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setMsg('authMsg', '');
      }
    } catch (e) { setMsg('authMsg', explain(e), true); }
    finally { $('signInBtn').disabled = $('signUpBtn').disabled = false; }
  }

  // ------------------------------------------------------------------ PAIRING / ROOMS
  let room = null;            // { id, code, creator, expiresAt, joinExpiresAt }
  let peerName = '';
  let members = [];
  let lobbyCh = null, sigCh = null;
  let pendingJoin = null;
  let helloTimer = null, expiryTimer = null, peerLeaseTimer = null;
  let activePeerSession = null, activePeerDeviceId = null, peerLeaseLost = false;
  let peerSeen = false; // অন্য ডিভাইসের সাথে অন্তত একবার যোগাযোগ হয়েছে কি না (না হলে auto-reconnect নয়)

  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 31 অক্ষর, 0/O/1/I/L বাদ
  function genCode() {
    let out = '';
    while (out.length < 8) {
      const b = crypto.getRandomValues(new Uint8Array(16));
      for (const x of b) { if (x < 248 && out.length < 8) out += ALPHABET[x % 31]; }
    }
    return out;
  }
  const prettyCode = (c) => c.slice(0, 4) + '-' + c.slice(4);
  const linkFor = (code) => `${location.origin}${location.pathname}?join=${code}`;

  function saveSession() { if (room) store.set('session', { id: room.id, creator: room.creator, expiresAt: room.expiresAt, peerSession: room.creator ? null : activePeerSession }); }

  async function createRoom() {
    if (!user) return setMsg('pairMsg', t('err.session'), true);
    $('createRoomBtn').disabled = true; setMsg('pairMsg', '…');
    try {
      log('info', 'Pairing: create room requested');
      await leaveSession(true);
      let row = null;
      for (let i = 0; i < 5 && !row; i++) {
        const code = genCode();
        const { data, error } = await sb.from('device_rooms')
          .insert({ owner_id: user.id, room_code: code, owner_device_id: deviceId, owner_device_name: deviceName })
          .select('id, room_code, expires_at, join_expires_at').single();
        if (!error) row = data; else if (error.code !== '23505') throw error; // 23505 = কোড আগে থেকে আছে, আবার চেষ্টা
      }
      if (!row) throw new Error('Could not allocate room code');
      room = { id: row.id, code: row.room_code, creator: true, ownerDeviceId: deviceId, expiresAt: row.expires_at, joinExpiresAt: row.join_expires_at };
      manualStop = false; attempt = 0; saveSession();
      renderRoomBox(); setMsg('pairMsg', t('pair.created'));
      log('info', 'Room created; opening Realtime channels');
      await startSignaling();
      log('info', 'Pairing: lobby and signaling channels ready');
      await refreshMembers();
      setState('waiting');
    } catch (e) { room = null; setMsg('pairMsg', explain(e), true); setState('idle'); }
    finally { $('createRoomBtn').disabled = false; }
  }

  function renderRoomBox() {
    const box = $('roomBox');
    if (!room || !room.creator) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('pairCodeText').textContent = prettyCode(room.code);
    const link = linkFor(room.code); $('pairLinkInput').value = link;
    const q = $('qr'); q.textContent = '';
    if (window.QRCode) { try { new QRCode(q, { text: link, width: 176, height: 176, correctLevel: QRCode.CorrectLevel.M }); } catch (e) { log('warn', 'QR failed: ' + e.message); } }
    tickExpiry(); clearInterval(expiryTimer); expiryTimer = setInterval(tickExpiry, 1000);
  }
  function tickExpiry() {
    if (!room || !room.creator) return;
    const left = new Date(room.joinExpiresAt) - Date.now();
    const n = $('roomExpiry');
    if (left <= 0) { n.textContent = t('pair.joinClosed'); clearInterval(expiryTimer); return; }
    const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
    n.textContent = t('pair.expires', { t: `${m}:${String(s).padStart(2, '0')}` });
  }

  async function joinRoom(raw) {
    if (!user) { pendingJoin = raw; return; }
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) return setMsg('pairMsg', t('join.badCode'), true);
    $('joinBtn').disabled = true; setMsg('pairMsg', '…');
    try {
      log('info', 'Pairing: join requested');
      await leaveSession(true);
      log('info', 'Pairing: calling join_room');
      const { data, error } = await sb.rpc('join_room', { p_code: code, p_device_id: deviceId, p_device_name: deviceName });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      const { data: roomMeta, error: roomMetaError } = await sb.from('device_rooms').select('owner_device_id').eq('id', data.room_id).single();
      if (roomMetaError) throw roomMetaError;
      room = { id: data.room_id, code: null, creator: false, ownerDeviceId: roomMeta.owner_device_id, expiresAt: data.expires_at, joinExpiresAt: null, creatorName: data.owner_device_name };
      peerName = data.owner_device_name || '';
      manualStop = false; attempt = 0;
      log('info', 'Pairing: join_room returned ' + data.status);
      $('joinCodeInput').value = '';
      if (data.status === 'approved') await onApproved();
      else await waitForApproval();
    } catch (e) { room = null; setMsg('pairMsg', explain(e), true); setState('idle'); }
    finally { $('joinBtn').disabled = false; }
  }

  async function waitForApproval() {
    setState('pending'); setMsg('pairMsg', t('join.pending'));
    renderMembers();
    await openLobby();
    const hello = () => lobbyCh && lobbyCh.send({ type: 'broadcast', event: 'm', payload: { t: 'hello', device_id: deviceId, name: deviceName } }).catch(() => {});
    hello(); clearInterval(helloTimer); helloTimer = setInterval(hello, 4000);
  }

  async function onApproved() {
    clearInterval(helloTimer);
    setMsg('pairMsg', t('join.approved'));
    renderMembers();
    peerSeen = true;
    peerLeaseLost = false;
    log('info', 'Pairing: claiming active peer session');
    await claimActivePeer();
    saveSession();
    log('info', 'Pairing: opening signaling channels');
    await startSignaling(); setState('waiting');
    await sendHello(); armConnTimeout();
  }

  async function confirmApproval() { // lobby বার্তা বিশ্বাস না করে DB থেকে নিশ্চিত হই
    const { data, error } = await sb.from('device_room_members').select('status').eq('room_id', room.id).eq('device_id', deviceId).maybeSingle();
    if (error) throw error;
    return data ? data.status : 'removed';
  }

  async function resumeSession() {
    const s = store.get('session'); if (!s || !user) return;
    setMsg('homeMsg', '…');
    try {
      const { data: r, error } = await sb.from('device_rooms').select('id, room_code, expires_at, join_expires_at, owner_device_id, owner_device_name').eq('id', s.id).maybeSingle();
      if (error) throw error;
      if (!r || new Date(r.expires_at) < Date.now()) { store.del('session'); setState(state); return setMsg('homeMsg', t('home.sessionGone'), true); }
      const creator = r.owner_device_id === deviceId;
      room = { id: r.id, code: creator ? r.room_code : null, creator, ownerDeviceId: r.owner_device_id, expiresAt: r.expires_at, joinExpiresAt: r.join_expires_at };
      if (!creator) {
        const st = await confirmApproval();
        if (st !== 'approved') { room = null; store.del('session'); setState(state); return setMsg('homeMsg', t('home.sessionGone'), true); }
        peerName = r.owner_device_name || '';
        activePeerSession = s.peerSession || null;
        if (!activePeerSession) throw new Error('peer_session_missing_repair_pairing');
        const { data: renewed, error: renewError } = await sb.rpc('nova_renew_peer', { p_room: room.id, p_device_id: deviceId, p_session_id: activePeerSession });
        if (renewError) throw renewError;
        if (renewed !== true) throw new Error('peer_session_replaced');
        startPeerLeaseRenewal();
      }
      manualStop = false; attempt = 0; peerLeaseLost = false; setMsg('homeMsg', '');
      if (creator) { renderRoomBox(); await startSignaling(); await refreshMembers(); setState('waiting'); }
      else { peerSeen = true; saveSession(); await startSignaling(); setState('waiting'); await sendHello(); armConnTimeout(); }
      log('info', 'Session resumed');
    } catch (e) { room = null; setMsg('homeMsg', explain(e), true); setState('idle'); }
  }

  async function closeRoom() { // creator: session মুছে ফেলো
    if (!room || !room.creator) return leaveSession();
    if (!confirm(t('pair.closeConfirm'))) return;
    try {
      await broadcast(lobbyCh, { t: 'closed' }); await broadcast(sigCh, { t: 'closed' });
      const { error } = await sb.from('device_rooms').delete().eq('id', room.id);
      if (error) throw error;
    } catch (e) { setMsg('pairMsg', explain(e), true); }
    await leaveSession(); store.del('session'); setState('idle'); setMsg('pairMsg', t('pair.closed'));
  }

  // ------------------------------------------------------------------ members (approval / trusted devices)
  async function refreshMembers() {
    if (!room || !room.creator) return;
    const { data, error } = await sb.from('device_room_members').select('id, device_id, device_name, status, created_at').eq('room_id', room.id).order('created_at');
    if (error) { setMsg('pairMsg', explain(error), true); return; }
    members = data || []; renderMembers();
  }
  function renderMembers() {
    const box = $('memberList'); box.textContent = '';
    const list = room && room.creator ? members : (room ? [{ id: 'c', device_name: room.creatorName || peerName || 'Device', status: state === 'pending' ? 'pending' : 'approved', creatorRow: true }] : []);
    $('memberEmpty').classList.toggle('hidden', list.length > 0);
    const pend = list.filter((m) => m.status === 'pending').length;
    $('pendingBadge').classList.toggle('hidden', !(pend && room && room.creator)); $('pendingBadge').textContent = pend;
    $('navBadge').classList.toggle('hidden', !(pend && room && room.creator));
    for (const m of list) {
      const row = el('div', 'item');
      const info = el('div', 'grow'); info.append(el('b', '', m.device_name), el('small', 'muted', t('mem.' + m.status)));
      row.append(info);
      if (room.creator) {
        if (m.status === 'pending') {
          const a = el('button', 'primary small', t('mem.approve')); a.onclick = () => decide(m, 'approved');
          const r = el('button', 'ghost small', t('mem.reject')); r.onclick = () => decide(m, 'rejected');
          row.append(a, r);
        } else {
          const x = el('button', 'ghost small', t('mem.remove')); x.onclick = () => removeMember(m); row.append(x);
        }
      }
      box.append(row);
    }
  }
  async function decide(m, status) {
    try {
      const { error } = await sb.from('device_room_members').update({ status }).eq('id', m.id);
      if (error) throw error;
      if (status !== 'approved') {
        await sb.rpc('nova_revoke_peer', { p_room: room.id, p_device_id: m.device_id });
        if (activePeerDeviceId === m.device_id) { closePeer(); xfer.detach(); activePeerDeviceId = null; activePeerSession = null; clearInterval(peerLeaseTimer); peerLeaseTimer = null; setState('waiting'); }
      }
      await broadcast(lobbyCh, { t: 'decision', device_id: m.device_id, status });
      log('info', `Device ${status}: ${m.device_name}`); addHistory('conn', t('mem.' + status) + ': ' + m.device_name);
      await refreshMembers();
    } catch (e) { setMsg('pairMsg', explain(e), true); }
  }
  async function removeMember(m) {
    try {
      const { error } = await sb.from('device_room_members').delete().eq('id', m.id);
      if (error) throw error;
      await broadcast(lobbyCh, { t: 'decision', device_id: m.device_id, status: 'removed' });
      await sb.rpc('nova_revoke_peer', { p_room: room.id, p_device_id: m.device_id });
      if (activePeerDeviceId === m.device_id) { try { await broadcast(sigCh, signalPayload({ t: 'bye' })); } catch (_) {} closePeer(); xfer.detach(); activePeerDeviceId = null; activePeerSession = null; setState('waiting'); }
      addHistory('conn', t('mem.removed') + ': ' + m.device_name);
      await refreshMembers();
    } catch (e) { setMsg('pairMsg', explain(e), true); }
  }

  // ------------------------------------------------------------------ Realtime (private channels)
  async function openChannel(kind, onMsg) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('not_authenticated');
    sb.realtime.setAuth(session.access_token);
    log('info', `Realtime ${kind}: subscribing`);
    const ch = sb.channel(`nova:${room.id}:${kind}`, { config: { private: true, broadcast: { self: false, ack: false } } });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => { try { Promise.resolve(onMsg(payload || {})).catch((e) => log('error', 'handler: ' + e.message)); } catch (e) { log('error', 'handler: ' + e.message); } });
    await new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('Realtime TIMED_OUT')), 12000);
      let first = true;
      ch.subscribe((s, err) => {
        log('info', `Realtime ${kind}: ${s}${err ? ' ' + err.message : ''}`);
        if (s === 'SUBSCRIBED') { clearTimeout(to); first = false; resolve(); }
        else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) {
          if (first) { clearTimeout(to); first = false; reject(new Error(`Realtime ${s}${err ? ': ' + err.message : ''}`)); }
          else if (s !== 'CLOSED' && !manualStop) scheduleReconnect('realtime ' + s);
        }
      });
    });
    return ch;
  }
  async function broadcast(ch, payload) {
    if (!ch) return;
    const r = await ch.send({ type: 'broadcast', event: 'm', payload }); // সফল হলে "ok" string ফেরত আসে
    if (r !== 'ok') throw new Error('Realtime send ' + r);
  }
  async function openLobby() {
    if (lobbyCh && lobbyCh.state === 'joined') return;
    if (lobbyCh) { try { await sb.removeChannel(lobbyCh); } catch (_) {} }
    lobbyCh = await openChannel('lobby', onLobby);
  }
  async function startSignaling() {
    await openLobby();
    if (sigCh && sigCh.state === 'joined') return;
    if (sigCh) { try { await sb.removeChannel(sigCh); } catch (_) {} sigCh = null; }
    sigCh = await openChannel('sig', onSig);
  }

  function onLobby(m) {
    if (!room) return;
    if (room.creator && m.t === 'hello') {
      refreshMembers().then(() => {
        const mem = members.find((x) => x.device_id === m.device_id);
        if (mem && mem.status === 'pending' && !onLobby.seen[m.device_id]) { onLobby.seen[m.device_id] = 1; toast(t('mem.request', { n: mem.device_name })); notify('conn', 'mem.request', { n: mem.device_name }); }
      });
    } else if (!room.creator && m.t === 'peer_replaced' && m.device_id === deviceId) {
      peerLeaseLost = true; clearInterval(peerLeaseTimer); peerLeaseTimer = null;
      closePeer(); xfer.detach(); setState('waiting');
      toast(I18N.lang === 'bn' ? 'অন্য ডিভাইস সংযুক্ত হয়েছে। এই ডিভাইসের সংযোগ বন্ধ করা হয়েছে।' : 'Another device connected. This device has been disconnected.');
    } else if (!room.creator && m.t === 'decision' && m.device_id === deviceId) {
      confirmApproval().then(async (st) => {
        if (st === 'approved' && state === 'pending') await onApproved();
        else if (st !== 'approved') { setMsg('pairMsg', t('join.' + (st === 'rejected' ? 'rejected' : 'removed')), true); await leaveSession(); store.del('session'); setState('idle'); }
      }).catch((e) => setMsg('pairMsg', explain(e), true));
    } else if (m.t === 'closed' && !room.creator) {
      setMsg('pairMsg', t('join.removed'), true); leaveSession().then(() => { store.del('session'); setState('idle'); });
    }
  }
  onLobby.seen = {};

  // ------------------------------------------------------------------ WebRTC
  const MAX_ATTEMPTS = 6;
  let pc = null, dc = null, sid = 0, peerBoot = null;
  let pendingCands = [], outCands = [], offerSent = false;
  let attempt = 0, rcTimer = null, discTimer = null, connTimer = null, manualStop = false, lastOfferAt = 0;

  async function rtcConfig() {
    const servers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    if (Array.isArray(cfg.EXTRA_ICE_SERVERS)) servers.push(...cfg.EXTRA_ICE_SERVERS);
    if (cfg.TURN_FUNCTION_URL) {
      try {
        const { data: { session } } = await sb.auth.getSession();
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
        const r = await fetch(cfg.TURN_FUNCTION_URL, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token, apikey: cfg.SUPABASE_ANON_KEY }, body: '{}' });
        clearTimeout(to);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); if (j.iceServers) servers.push(...[].concat(j.iceServers));
        log('info', 'TURN credentials loaded');
      } catch (e) { log('warn', 'TURN unavailable (STUN only): ' + e.message); }
    }
    return { iceServers: servers };
  }

  const isLive = () => dc && dc.readyState === 'open';

  function closePeer() {
    clearTimeout(discTimer); clearTimeout(connTimer);
    if (dc) { dc.onopen = dc.onclose = dc.onmessage = dc.onerror = null; try { dc.close(); } catch (_) {} dc = null; }
    if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.oniceconnectionstatechange = pc.ondatachannel = null; try { pc.close(); } catch (_) {} pc = null; }
    pendingCands = []; outCands = []; offerSent = false;
  }

  function newPeer(conf) {
    log('info', 'WebRTC: creating peer connection');
    const mine = new RTCPeerConnection(conf); pc = mine;
    mine.onicecandidate = (e) => {
      if (!e.candidate || mine !== pc) return;
      const msg = signalPayload({ t: 'cand', sid, c: e.candidate.toJSON() });
      if (room && room.creator && !offerSent) outCands.push(msg); else broadcast(sigCh, msg).catch((err) => log('warn', 'cand send: ' + err.message));
    };
    const onState = () => {
      if (mine !== pc) return;
      const st = mine.connectionState || mine.iceConnectionState;
      log('info', 'Peer state: ' + st);
      if (st === 'disconnected') { clearTimeout(discTimer); discTimer = setTimeout(() => { if (mine === pc && ['disconnected'].includes(mine.connectionState || mine.iceConnectionState)) onLost('disconnected'); }, 4000); }
      else if (st === 'failed') onLost('failed');
      else if (st === 'connected' || st === 'completed') clearTimeout(discTimer);
    };
    mine.onconnectionstatechange = onState; mine.oniceconnectionstatechange = onState;
    mine.ondatachannel = (e) => bindDC(e.channel, mine);
    return mine;
  }

  function bindDC(ch, owner) {
    dc = ch; ch.binaryType = 'arraybuffer';
    log('info', 'DataChannel state: ' + ch.readyState);
    xfer.attach(ch);
    ch.onopen = () => {
      if (owner !== pc) return;
      clearTimeout(connTimer); clearTimeout(rcTimer); rcTimer = null; attempt = 0;
      lastConnectedAt = Date.now(); store.set('lastConnected', lastConnectedAt);
      setState('connected'); setMsg('homeMsg', ''); setMsg('pairMsg', '');
      addHistory('conn', t('hist.connectedTo', { n: peerName || '—' })); notify('conn', 'notif.connected');
      log('info', 'DataChannel open'); detectRoute(owner);
    };
    ch.onclose = () => { if (owner === pc) onLost('channel closed'); };
    ch.onerror = (e) => log('warn', 'DataChannel error: ' + ((e && e.error && e.error.message) || 'unknown'));
    if (ch.readyState === 'open') ch.onopen(); // কিছু browser-এ channel আগেই open থাকে
  }

  async function detectRoute(owner) {
    setTimeout(async () => {
      try {
        if (owner !== pc) return;
        const stats = await owner.getStats(); let pair = null; const byId = {};
        stats.forEach((s) => { byId[s.id] = s; });
        stats.forEach((s) => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = byId[s.selectedCandidatePairId]; });
        if (!pair) stats.forEach((s) => { if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s; });
        if (!pair) return;
        const l = byId[pair.localCandidateId], r = byId[pair.remoteCandidateId];
        const types = [l && l.candidateType, r && r.candidateType];
        $('stRoute').textContent = types.includes('relay') ? t('route.relay') : types.every((x) => x === 'host') ? t('route.local') : t('route.direct');
        log('info', 'Route: ' + types.join('/'));
      } catch (e) { log('warn', 'getStats: ' + e.message); }
    }, 1500);
  }

  async function renewActivePeer() {
    if (!room || room.creator || !activePeerSession) throw new Error('peer_session_missing');
    const { data: lease, error: readError } = await sb.from('nova_active_peers')
      .select('device_id, session_id, expires_at').eq('room_id', room.id).maybeSingle();
    if (readError) throw readError;
    if (!lease || new Date(lease.expires_at).getTime() <= Date.now()) {
      const nextSession = crypto.randomUUID();
      const { data: reclaimed, error: reclaimError } = await sb.rpc('nova_reclaim_peer', {
        p_room: room.id, p_device_id: deviceId, p_session_id: nextSession
      });
      if (reclaimError) throw reclaimError;
      if (reclaimed !== true) { peerLeaseLost = true; throw new Error('peer_session_replaced'); }
      activePeerSession = nextSession; saveSession(); startPeerLeaseRenewal();
      return;
    }
    if (lease.device_id !== deviceId || lease.session_id !== activePeerSession) { peerLeaseLost = true; clearInterval(peerLeaseTimer); peerLeaseTimer = null; throw new Error('peer_session_replaced'); }
    const { data, error } = await sb.rpc('nova_renew_peer', { p_room: room.id, p_device_id: deviceId, p_session_id: activePeerSession });
    if (error) throw error;
    if (data !== true) { peerLeaseLost = true; clearInterval(peerLeaseTimer); peerLeaseTimer = null; throw new Error('peer_session_replaced'); }
  }

  function startPeerLeaseRenewal() {
    clearInterval(peerLeaseTimer);
    peerLeaseTimer = setInterval(() => {
      if (!room || room.creator || !activePeerSession || peerLeaseLost) return;
      renewActivePeer().catch((e) => {
        peerLeaseLost = true; clearInterval(peerLeaseTimer); peerLeaseTimer = null;
        log('warn', 'Peer lease lost: ' + e.message);
        closePeer(); xfer.detach(); setState('waiting');
      });
    }, 30000);
  }

  async function claimActivePeer() {
    if (!room || room.creator) return;
    activePeerSession = crypto.randomUUID();
    const { data, error } = await sb.rpc('nova_claim_peer', { p_room: room.id, p_device_id: deviceId, p_session_id: activePeerSession });
    if (error) throw error;
    if (data && data.error) throw new Error(data.error);
    if (!data || data.ok !== true) throw new Error('peer_claim_failed');
    peerLeaseLost = false;
    startPeerLeaseRenewal();
  }

  function signalPayload(payload) {
    if (!room) return payload;
    return Object.assign({}, payload, {
      from_device_id: deviceId,
      to_device_id: room.creator ? activePeerDeviceId : room.ownerDeviceId,
      peer_session: activePeerSession
    });
  }

  async function sendHello() {
    await broadcast(sigCh, signalPayload({ t: 'hello', boot: bootId, name: deviceName }));
  }

  // Creator = initiator (offer পাঠায়); Joiner = answerer
  async function startOffer() {
    if (!room || !room.creator || !activePeerDeviceId || !activePeerSession) return;
    closePeer(); xfer.detach();
    sid = crypto.randomUUID(); lastOfferAt = Date.now();
    setState('connecting');
    log('info', 'WebRTC: creating offer');
    const conf = await rtcConfig();
    const mine = newPeer(conf);
    bindDC(mine.createDataChannel('nova', { ordered: true }), mine);
    const offer = await mine.createOffer(); await mine.setLocalDescription(offer);
    await broadcast(sigCh, signalPayload({ t: 'offer', sid, sdp: offer.sdp, name: deviceName }));
    offerSent = true;
    for (const c of outCands) broadcast(sigCh, c).catch(() => {}); outCands = [];
    armConnTimeout();
  }

  async function onOffer(m) {
    if (!m.sdp || !m.sid) { log('warn', 'WebRTC: ignored malformed offer'); return; }
    log('info', 'WebRTC: offer received');
    if (pc && sid === m.sid) return; // duplicate
    closePeer(); xfer.detach(); peerSeen = true; sid = m.sid;
    if (m.name) peerName = String(m.name).slice(0, 40);
    setState('connecting');
    const conf = await rtcConfig(); const mine = newPeer(conf);
    await mine.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    for (const c of pendingCands.filter((x) => x.sid === sid)) await mine.addIceCandidate(c.c).catch((e) => log('warn', 'addIce: ' + e.message));
    pendingCands = [];
    const ans = await mine.createAnswer(); await mine.setLocalDescription(ans);
    await broadcast(sigCh, signalPayload({ t: 'answer', sid, sdp: ans.sdp, name: deviceName }));
    armConnTimeout();
  }

  async function onAnswer(m) {
    if (!pc || m.sid !== sid || pc.signalingState !== 'have-local-offer') return;
    if (m.name) peerName = String(m.name).slice(0, 40);
    log('info', 'WebRTC: answer received');
    await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    for (const c of pendingCands.filter((x) => x.sid === sid)) await pc.addIceCandidate(c.c).catch((e) => log('warn', 'addIce: ' + e.message));
    pendingCands = [];
  }

  async function onCand(m) {
    if (!m.c || m.sid !== sid) return;
    if (pc && m.sid === sid && pc.remoteDescription) await pc.addIceCandidate(m.c).catch((e) => log('warn', 'addIce: ' + e.message));
    else pendingCands.push({ sid: m.sid, c: m.c });
  }

  async function onSig(m) {
    if (!room || !m || m.from_device_id === deviceId) return;
    if (room.creator) {
      if (m.t === 'hello') {
        if (m.to_device_id !== deviceId || !m.from_device_id || !m.peer_session) return;
        const { data: lease, error } = await sb.from('nova_active_peers')
          .select('device_id, session_id, expires_at')
          .eq('room_id', room.id).maybeSingle();
        if (error) throw error;
        if (!lease || lease.device_id !== m.from_device_id || lease.session_id !== m.peer_session || new Date(lease.expires_at).getTime() <= Date.now()) return;
        if (activePeerDeviceId !== lease.device_id || activePeerSession !== lease.session_id) {
          const replacedDeviceId = activePeerDeviceId;
          closePeer(); xfer.detach();
          activePeerDeviceId = lease.device_id; activePeerSession = lease.session_id;
          if (replacedDeviceId && replacedDeviceId !== lease.device_id) await broadcast(lobbyCh, { t: 'peer_replaced', device_id: replacedDeviceId });
          peerBoot = null;
          clearInterval(peerLeaseTimer);
          peerLeaseTimer = setInterval(async () => {
            if (!room || !room.creator || !activePeerSession) return;
            try {
              const { data: current, error: leaseError } = await sb.from('nova_active_peers').select('device_id, session_id, expires_at').eq('room_id', room.id).maybeSingle();
              if (leaseError) throw leaseError;
              if (!current || current.device_id !== activePeerDeviceId || current.session_id !== activePeerSession || new Date(current.expires_at).getTime() <= Date.now()) {
                clearInterval(peerLeaseTimer); peerLeaseTimer = null;
                closePeer(); xfer.detach(); activePeerDeviceId = null; activePeerSession = null; setState('waiting');
              }
            } catch (e) { log('warn', 'Active peer check: ' + e.message); }
          }, 30000);
        }
        peerSeen = true;
        if (m.name) peerName = String(m.name).slice(0, 40);
        const sameBoot = peerBoot === m.boot; peerBoot = m.boot;
        if (sameBoot && (isLive() || Date.now() - lastOfferAt < 10000)) return;
        await startOffer();
        return;
      }
      if (!activePeerDeviceId || m.from_device_id !== activePeerDeviceId || m.to_device_id !== deviceId || m.peer_session !== activePeerSession) return;
      if (m.t !== 'bye') {
        const { data: lease, error } = await sb.from('nova_active_peers').select('device_id, session_id, expires_at').eq('room_id', room.id).maybeSingle();
        if (error) throw error;
        if (!lease || lease.device_id !== activePeerDeviceId || lease.session_id !== activePeerSession || new Date(lease.expires_at).getTime() <= Date.now()) return;
      }
    } else {
      if (!activePeerSession || m.from_device_id !== room.ownerDeviceId || m.to_device_id !== deviceId || m.peer_session !== activePeerSession) return;
      if (m.t !== 'closed' && m.t !== 'bye') {
        const { data: lease, error } = await sb.from('nova_active_peers').select('device_id, session_id, expires_at').eq('room_id', room.id).maybeSingle();
        if (error) throw error;
        if (!lease || lease.device_id !== deviceId || lease.session_id !== activePeerSession || new Date(lease.expires_at).getTime() <= Date.now()) return;
      }
    }

    if (m.t === 'offer' && !room.creator) await onOffer(m);
    else if (m.t === 'answer' && room.creator) await onAnswer(m);
    else if (m.t === 'cand') await onCand(m);
    else if (m.t === 'bye') {
      if (room.creator && activePeerDeviceId) {
        await sb.rpc('nova_revoke_peer', { p_room: room.id, p_device_id: activePeerDeviceId });
        activePeerDeviceId = null; activePeerSession = null;
      }
      closePeer(); xfer.detach(); setState('waiting'); addHistory('conn', t('hist.peerLeft'));
    } else if (m.t === 'closed' && !room.creator) {
      setMsg('pairMsg', t('join.removed'), true);
      leaveSession().then(() => { store.del('session'); setState('idle'); });
    }
  }

  // ------------------------------------------------------------------ reconnect
  function armConnTimeout() {
    clearTimeout(connTimer);
    connTimer = setTimeout(() => { if (room && !isLive() && !manualStop) { log('warn', 'Connect timeout'); closePeer(); scheduleReconnect('timeout'); } }, 25000);
  }
  function onLost(reason) {
    if (!room || manualStop || peerLeaseLost) return;
    const wasLive = state === 'connected';
    log('warn', 'Connection lost: ' + reason);
    closePeer(); xfer.detach('connection_lost');
    if (wasLive) { addHistory('error', t('hist.lost')); notify('conn', 'notif.lost'); }
    scheduleReconnect(reason);
  }
  function scheduleReconnect(reason, immediate) {
    if (!room || manualStop || peerLeaseLost || rcTimer || isLive() || !peerSeen) return;
    if (!navigator.onLine) { setState('reconnecting', { attempt: attempt || 1, delay: 0 }); return; } // 'online' event এ আবার চেষ্টা হবে
    if (attempt >= MAX_ATTEMPTS) { setState('failed'); addHistory('error', t('hist.gaveUp')); return; }
    attempt++;
    const delay = immediate ? 300 : Math.min(60000, 1500 * 2 ** (attempt - 1)) + Math.random() * 500; // exponential backoff + jitter
    setState('reconnecting', { attempt, delay });
    log('info', `Reconnect #${attempt} in ${Math.round(delay)}ms (${reason})`);
    rcTimer = setTimeout(async () => {
      rcTimer = null;
      if (!room || manualStop || isLive()) return;
      try {
        if (!sigCh || sigCh.state !== 'joined') await startSignaling();
        if (room.creator) await startOffer(); else { await renewActivePeer(); await sendHello(); armConnTimeout(); }
      } catch (e) { log('error', 'Reconnect failed: ' + explain(e)); scheduleReconnect('retry'); }
    }, delay);
  }
  function reconnectNow() {
    if (!room) return; manualStop = false; attempt = 0; clearTimeout(rcTimer); rcTimer = null;
    scheduleReconnect('manual', true);
  }
  function kick(why) { // নেটওয়ার্ক বদল / app ফিরে আসা
    if (!room || manualStop || isLive()) return;
    if (state === 'pending' || !peerSeen) return;
    log('info', 'Kick: ' + why); attempt = 0; clearTimeout(rcTimer); rcTimer = null; scheduleReconnect(why, true);
  }
  window.addEventListener('online', () => { updateNetworkInfo(); kick('online'); });
  window.addEventListener('offline', () => { updateNetworkInfo(); log('warn', 'Browser offline'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick('foreground'); });
  if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', () => { updateNetworkInfo(); kick('network change'); });

  // ------------------------------------------------------------------ leave / disconnect
  async function leaveSession(silent) {
    const oldRoom = room, oldSession = activePeerSession, oldPeer = activePeerDeviceId;
    manualStop = true; clearTimeout(rcTimer); rcTimer = null; clearInterval(helloTimer); clearInterval(expiryTimer); clearInterval(peerLeaseTimer); peerLeaseTimer = null;
    if (sigCh && sigCh.state === 'joined' && !silent) { try { await broadcast(sigCh, signalPayload({ t: 'bye' })); } catch (_) {} }
    if (oldRoom && oldSession) {
      try {
        if (oldRoom.creator && oldPeer) await sb.rpc('nova_revoke_peer', { p_room: oldRoom.id, p_device_id: oldPeer });
        else if (!oldRoom.creator) await sb.rpc('nova_release_peer', { p_room: oldRoom.id, p_device_id: deviceId, p_session_id: oldSession });
      } catch (e) { log('warn', 'Peer lease release: ' + e.message); }
    }
    closePeer(); xfer.detach();
    for (const ch of [sigCh, lobbyCh]) if (ch) { try { await sb.removeChannel(ch); } catch (_) {} }
    sigCh = lobbyCh = null; room = null; members = []; peerName = ''; peerBoot = null; peerSeen = false; activePeerSession = null; activePeerDeviceId = null; peerLeaseLost = false; onLobby.seen = {};
    $('roomBox').classList.add('hidden'); renderMembers();
  }
  async function disconnect() {
    await leaveSession(); setState('idle'); addHistory('conn', t('hist.disconnected')); setMsg('pairMsg', '');
  }

  // ------------------------------------------------------------------ transfer UI
  const iosLike = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canStream = () => typeof window.showSaveFilePicker === 'function';
  function refreshHint() { $('transferHint').textContent = canStream() ? t('xfer.hintStream') : (iosLike ? t('xfer.hintIos', { mb: Math.round(NovaTransfer.MEM_LIMIT / 1048576) }) : t('xfer.hintMem')); }

  const rowEls = new Map();
  function makeRow(it) {
    const row = el('div', 'item xfer'); row.dataset.id = it.id;
    const top = el('div', 'item-top'); const name = el('b', 'grow name'); const size = el('small', 'muted');
    top.append(el('span', 'dir'), name, size);
    const bar = el('div', 'bar'); const fill = el('i'); bar.append(fill);
    const sub = el('div', 'item-sub'); const st = el('span'); const sp = el('span', 'muted');
    sub.append(st, sp);
    const acts = el('div', 'item-actions');
    const mk = (act, cls) => { const b = el('button', cls); b.dataset.act = act; return b; };
    const accept = mk('accept', 'primary small'), reject = mk('reject', 'ghost small'), cancel = mk('cancel', 'ghost small'), retry = mk('retry', 'secondary small'), share = mk('share', 'secondary small');
    const dl = el('a', 'btn small'); dl.textContent = '';
    acts.append(accept, reject, cancel, retry, share, dl);
    row.append(top, bar, sub, acts);
    row._update = () => {
      const s = it.status; const pct = it.size ? Math.min(100, Math.floor(it.done / it.size * 100)) : (s === 'done' ? 100 : 0);
      row.className = 'item xfer s-' + s;
      top.firstChild.textContent = it.dir === 'out' ? '↑' : '↓';
      name.textContent = it.name; size.textContent = fmtSize(it.size);
      fill.style.width = pct + '%'; bar.classList.toggle('hidden', !['sending', 'receiving', 'done'].includes(s));
      const why = it.reason ? ' — ' + (I18N.has('why.' + it.reason) ? t('why.' + it.reason) : it.reason) : '';
      st.textContent = t('st.' + s) + why + (['sending', 'receiving'].includes(s) ? ` · ${pct}%` : '');
      sp.textContent = ['sending', 'receiving'].includes(s) && it.speed ? fmtSize(it.speed) + '/s' : (s === 'done' && it.mode === 'disk' ? t('st.savedDisk') : '');
      accept.textContent = t('xfer.accept'); reject.textContent = t('xfer.decline'); cancel.textContent = t('xfer.cancel'); retry.textContent = t('xfer.retry'); share.textContent = t('xfer.share');
      accept.classList.toggle('hidden', !(it.dir === 'in' && s === 'pending')); reject.classList.toggle('hidden', !(it.dir === 'in' && s === 'pending'));
      cancel.classList.toggle('hidden', !(['queued', 'waiting', 'sending', 'receiving'].includes(s)));
      retry.classList.toggle('hidden', !(it.dir === 'out' && ['failed', 'cancelled', 'rejected'].includes(s) && isLive()));
      const memDone = it.dir === 'in' && s === 'done' && it.url;
      dl.classList.toggle('hidden', !memDone); if (memDone) { dl.href = it.url; dl.download = it.name; dl.textContent = t('xfer.download'); }
      share.classList.toggle('hidden', !(memDone && navigator.canShare && navigator.share));
    };
    return row;
  }
  function renderTransfers(list) {
    const box = $('transferList'); const keep = new Set();
    for (const it of list) {
      keep.add(it.id);
      let row = rowEls.get(it.id);
      if (!row) { row = makeRow(it); rowEls.set(it.id, row); box.prepend(row); }
      row._update();
    }
    for (const [id, row] of rowEls) if (!keep.has(id)) { row.remove(); rowEls.delete(id); }
    $('transferEmpty').classList.toggle('hidden', list.length > 0);
  }
  $('transferList').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.closest('.xfer').dataset.id; const act = b.dataset.act; const it = xfer.items.get(id);
    if (act === 'accept') xfer.accept(id); // user gesture সরাসরি পাস হয় (save dialog-এর জন্য জরুরি)
    else if (act === 'reject') xfer.reject(id);
    else if (act === 'cancel') xfer.cancel(id);
    else if (act === 'retry') xfer.retry(id);
    else if (act === 'share' && it && it.blob) {
      try { const f = new File([it.blob], it.name, { type: it.mime }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); }
      catch (err) { if (err.name !== 'AbortError') toast(explain(err), true); }
    }
  });
  $('clearTransfersBtn').onclick = () => xfer.clearFinished();

  const receivedTexts = [];
  function renderReceived() {
    const box = $('receivedList'); box.textContent = ''; $('receivedEmpty').classList.toggle('hidden', receivedTexts.length > 0);
    for (const r of receivedTexts) {
      const row = el('div', 'item'); const body = el('div', 'grow text-body', r.text);
      const cp = el('button', 'secondary small', t('clip.copy')); cp.onclick = async () => { try { await navigator.clipboard.writeText(r.text); toast(t('clip.copied')); } catch (_) { toast(t('clip.copyFail'), true); } };
      row.append(body, cp); box.append(row);
    }
  }

  const xfer = NovaTransfer.create({
    t, log,
    canStream,
    onChange: renderTransfers,
    onText: (text) => { receivedTexts.unshift({ text, at: Date.now() }); if (receivedTexts.length > 30) receivedTexts.pop(); renderReceived(); toast(t('clip.got')); notify('xfer', 'notif.text'); },
    toast,
    notify: (kind, name) => notify('xfer', kind === 'incoming' ? 'notif.incoming' : kind === 'received' ? 'notif.received' : 'notif.sent', { n: name }),
    onStatus: (it) => {
      if (it.status === 'done') addHistory('transfer', `${it.dir === 'out' ? '↑' : '↓'} ${it.name} (${fmtSize(it.size)})`);
      else if (it.status === 'failed') addHistory('error', `${it.name}: ${it.reason}`);
    }
  });

  function sendFileList(list) {
    if (!isLive()) { log('warn', 'File transfer blocked: DataChannel is not open'); setMsg('transferMsg', t('xfer.notConnected'), true); return; }
    const files = [...list];
    log('info', `File transfer: queued ${files.length} file(s), ${files.reduce((n, f) => n + f.size, 0)} bytes`);
    setMsg('transferMsg', ''); xfer.sendFiles(files);
  }
  $('fileInput').onchange = (e) => { sendFileList(e.target.files); e.target.value = ''; };
  const dz = $('dropZone');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) sendFileList(e.dataTransfer.files); });

  // ------------------------------------------------------------------ clipboard bridge
  $('sendClipBtn').onclick = () => {
    try { if (xfer.sendText($('clipText').value)) { $('clipText').value = ''; setMsg('clipMsg', t('clip.sent')); } }
    catch (e) { setMsg('clipMsg', e.message === 'text_too_long' ? t('clip.tooLong') : t('xfer.notConnected'), true); }
  };
  $('pasteBtn').onclick = async () => {
    try { $('clipText').value = await navigator.clipboard.readText(); setMsg('clipMsg', ''); }
    catch (_) { setMsg('clipMsg', t('clip.pasteDenied'), true); }
  };

  // ------------------------------------------------------------------ notifications
  function notify(kind, key, vars) {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    if (kind === 'conn' && !settings.notifyConn) return;
    if (kind === 'xfer' && !settings.notifyXfer) return;
    const body = t(key, vars);
    const show = (reg) => reg ? reg.showNotification('NOVA CONNECT', { body, icon: './icon-192.png', tag: 'nova-' + kind }) : new Notification('NOVA CONNECT', { body, icon: './icon-192.png' });
    try { if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(show).catch(() => show()); else show(); } catch (_) {}
  }
  $('notifyBtn').onclick = async () => {
    if (!('Notification' in window)) return setMsg('notifyMsg', t('notif.unsupported'), true);
    try { const p = await Notification.requestPermission(); setMsg('notifyMsg', p === 'granted' ? t('notif.on') : t('notif.denied'), p !== 'granted'); }
    catch (e) { setMsg('notifyMsg', explain(e), true); }
  };
  $('notifyConnChk').onchange = (e) => { settings.notifyConn = e.target.checked; saveSettings(); };
  $('notifyXferChk').onchange = (e) => { settings.notifyXfer = e.target.checked; saveSettings(); };

  // ------------------------------------------------------------------ wire-up buttons
  $('signInBtn').onclick = () => auth('in'); $('signUpBtn').onclick = () => auth('up');
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') auth('in'); });
  $('signOutBtn').onclick = async () => { await leaveSession(); store.del('session'); await sb.auth.signOut(); };
  $('createRoomBtn').onclick = () => { log('info', 'UI: create pairing button clicked'); createRoom(); };
  $('joinBtn').onclick = () => { log('info', 'UI: join pairing button clicked'); joinRoom($('joinCodeInput').value); };
  $('joinCodeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom($('joinCodeInput').value); });
  $('closeRoomBtn').onclick = closeRoom;
  $('disconnectBtn').onclick = disconnect;
  $('resumeBtn').onclick = resumeSession;
  $('reconnectNowBtn').onclick = reconnectNow;
  $('copyCodeBtn').onclick = async () => { try { await navigator.clipboard.writeText(room.code); toast(t('pair.copied')); } catch (_) { toast(t('clip.copyFail'), true); } };
  $('shareLinkBtn').onclick = async () => {
    const url = linkFor(room.code);
    try { if (navigator.share) await navigator.share({ title: 'NOVA CONNECT', url }); else { await navigator.clipboard.writeText(url); toast(t('pair.copied')); } }
    catch (e) { if (e.name !== 'AbortError') toast(t('clip.copyFail'), true); }
  };
  $('copyLogBtn').onclick = async () => { try { await navigator.clipboard.writeText(logs.join('\n')); toast(t('clip.copied')); } catch (_) { toast(t('clip.copyFail'), true); } };
  $('clearHistoryBtn').onclick = () => { historyItems = []; store.set('history', historyItems); renderHistory(); };
  $('saveNameBtn').onclick = () => {
    const v = $('deviceNameInput').value.trim().slice(0, 40); if (!v) return;
    deviceName = v; store.set('deviceName', v); setState(state, stateExtra); toast(t('set.saved'));
  };
  $('langSelect').onchange = (e) => { settings.lang = e.target.value; saveSettings(); applyLang(); };
  $('themeSelect').onchange = (e) => { settings.theme = e.target.value; saveSettings(); applyTheme(); };
  $('forgetBtn').onclick = async () => {
    if (!confirm(t('priv.forgetConfirm'))) return;
    await leaveSession(true);
    try { Object.keys(localStorage).filter((k) => k.startsWith('nova.')).forEach((k) => localStorage.removeItem(k)); } catch (_) {}
    if (sb) await sb.auth.signOut(); location.reload();
  };

  // ------------------------------------------------------------------ service worker + update flow
  function initSW() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && window.__novaUpdating) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('./service-worker.js').then((reg) => {
      const show = () => $('updateBar').classList.remove('hidden');
      if (reg.waiting && navigator.serviceWorker.controller) show();
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) show(); });
      });
      $('updateBtn').onclick = () => { window.__novaUpdating = true; reg.waiting && reg.waiting.postMessage('SKIP_WAITING'); };
      setInterval(() => reg.update().catch(() => {}), 3600000);
    }).catch((e) => log('warn', 'SW register failed: ' + e.message));
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    const p = new URLSearchParams(location.search); const j = p.get('join');
    if (j) { pendingJoin = j; history.replaceState({}, '', location.pathname); } // pairing code URL-এ রেখে দেব না
    settings.lang = ['bn', 'en'].includes(settings.lang) ? settings.lang : 'bn';
    $('langSelect').value = settings.lang; $('themeSelect').value = settings.theme;
    $('notifyConnChk').checked = !!settings.notifyConn; $('notifyXferChk').checked = !!settings.notifyXfer;
    $('deviceNameInput').value = deviceName; $('versionText').textContent = 'NOVA CONNECT ' + VERSION;
    applyTheme(); applyLang(); initSW();
    log('info', `NOVA CONNECT ${VERSION} — ${deviceName}`);
    log('info', `Environment: ${location.protocol}//${location.host}; online=${navigator.onLine}; WebRTC=${typeof RTCPeerConnection === 'function'}`);

    if (!configured || !window.supabase) {
      setMsg('authMsg', !window.supabase ? t('err.sdk') : t('err.config'), true);
      $('signInBtn').disabled = $('signUpBtn').disabled = true; hideSplash(); return;
    }
    log('info', 'Supabase SDK loaded; creating client');
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, realtime: { params: { eventsPerSecond: 20 } } });
    sb.auth.onAuthStateChange((_ev, session) => { // এখানে await/DB call নয় (deadlock এড়াতে)
      user = session ? session.user : null;
      log('info', 'Auth state: ' + (_ev || 'unknown') + (user ? ' (signed in)' : ' (signed out)'));
      setTimeout(() => { if (user) showApp(); else { leaveSession(true); showAuth(); } }, 0);
    });
    try { const { data: { session } } = await sb.auth.getSession(); log('info', 'Auth session check: ' + (session ? 'session found' : 'no session')); if (session) { user = session.user; showApp(); } else showAuth(); }
    catch (e) { setMsg('authMsg', explain(e), true); showAuth(); }
    hideSplash();
  }
  function hideSplash() { setTimeout(() => { const s = $('splash'); s.classList.add('out'); setTimeout(() => s.remove(), 500); }, 600); }
  boot();
})();
