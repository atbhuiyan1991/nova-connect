/*
 * NOVA CONNECT v3 (সহজ সংস্করণ)
 * শুধু GitHub Pages + Supabase। দুই ডিভাইসে একই অ্যাকাউন্টে Sign in → একটি Inbox।
 *   text  → টেবিল inbox_items-এ row
 *   ফাইল  → প্রাইভেট Storage bucket "nova-files" + টেবিলে row
 *   অন্য ডিভাইস → Realtime দিয়ে সঙ্গে সঙ্গে জানে (+ অ্যাপ খুললে/ফিরে এলে রিফ্রেশ)
 * কোনো WebRTC, Pairing, TURN বা reconnect-লজিক নেই।
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cfg = window.NOVA_CONFIG || {};
  const I18N = window.NovaI18n;
  const t = (k, v) => I18N.t(k, v);
  const VERSION = 'v3.0';
  const BUCKET = cfg.BUCKET || 'nova-files';
  const MAX_MB = cfg.MAX_FILE_MB || 50;
  const MAX_TEXT = 100000;
  const iosLike = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // ------------------------------------------------------------------ helpers
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nova.' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('nova.' + k, JSON.stringify(v)); } catch (_) {} }
  };
  function guessName() {
    const ua = navigator.userAgent;
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /CrOS/.test(ua) ? 'Chromebook' : /Android/.test(ua) ? 'Android' : 'Browser';
  }
  let deviceId = store.get('deviceId');
  if (!deviceId) { deviceId = crypto.randomUUID(); store.set('deviceId', deviceId); }
  let deviceName = (store.get('deviceName') || guessName()).slice(0, 40);

  const logs = [];
  function log(level, msg) {
    logs.push(`${new Date().toTimeString().slice(0, 8)} ${level.toUpperCase().padEnd(5)} ${msg}`); if (logs.length > 150) logs.shift();
    (level === 'error' ? console.error : console.log)('[nova]', msg);
    const box = $('logBox'); if (box) box.textContent = logs.join('\n');
  }
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function setMsg(id, text, isErr) { const n = $(id); if (!n) return; n.textContent = text || ''; n.classList.toggle('error', !!isErr); }
  let toastTimer;
  function toast(msg, isErr) {
    const n = $('toast'); n.textContent = msg; n.classList.toggle('error', !!isErr); n.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.add('hidden'), 4000);
  }
  const fmtSize = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const safeName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(0, 120) || 'file';

  function explain(e) {
    const code = (e && e.code) || ''; const m = (e && (e.message || e.error)) || String(e);
    log('error', `${code ? '[' + code + '] ' : ''}${m}`);
    if (code === '42501' || /row-level security|permission denied|not authorized|Unauthorized/i.test(m)) return t('err.rls');
    if (code === '42P01' || code === 'PGRST205' || /does not exist|schema cache|Bucket not found|could not find/i.test(m)) return t('err.migration');
    if (/JWT|token/i.test(m)) return t('err.session');
    if (/Payload too large|exceeded the maximum|413/i.test(m)) return t('err.tooBigServer');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return t('err.network');
    return m;
  }

  // ------------------------------------------------------------------ settings
  const settings = Object.assign({ lang: 'bn', theme: 'dark', notify: true }, store.get('settings', {}));
  const saveSettings = () => store.set('settings', settings);
  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    $('themeColorMeta').setAttribute('content', settings.theme === 'light' ? '#eef3fa' : '#08111f');
  }
  function applyLang() {
    I18N.setLang(settings.lang); I18N.apply();
    $('limitHint').textContent = t('send.hint', { mb: MAX_MB });
    updateNet(); renderItems(); renderUploads();
  }

  // ------------------------------------------------------------------ views
  function showView(v) {
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('hidden', s.id !== 'view-' + v));
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) showView(b.dataset.view); });

  // ------------------------------------------------------------------ state
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/PASTE_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY);
  let sb = null, user = null, appShown = false, chan = null, live = false, resubTimer = null, resubTries = 0;
  let items = [];
  const blobs = new Map();       // id -> Blob (Download-এর পর)
  const uploads = new Map();     // id -> {name,size,pct,xhr}

  function updateNet() {
    const on = navigator.onLine;
    $('netDot').classList.toggle('online', on && (live || !appShown));
    $('netText').textContent = !on ? t('net.offline') : (live ? t('net.live') : t('net.online'));
  }
  window.addEventListener('online', () => { updateNet(); if (appShown) { loadItems(); if (!live) subscribe(); } });
  window.addEventListener('offline', updateNet);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && appShown) { loadItems(); if (!live) subscribe(); } });

  // ------------------------------------------------------------------ auth
  function showAuth() { $('viewAuth').classList.remove('hidden'); $('appRoot').classList.add('hidden'); appShown = false; unsubscribe(); }
  function showApp() {
    $('viewAuth').classList.add('hidden'); $('appRoot').classList.remove('hidden');
    $('userLabel').textContent = user && user.email || '';
    if (appShown) return; appShown = true;
    showView('inbox'); loadItems(); subscribe();
  }
  async function auth(kind) {
    const email = $('email').value.trim(), password = $('password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg('authMsg', t('auth.badEmail'), true);
    if (password.length < 8) return setMsg('authMsg', t('auth.badPassword'), true);
    $('signInBtn').disabled = $('signUpBtn').disabled = true; setMsg('authMsg', '…');
    try {
      if (kind === 'up') {
        const { data, error } = await sb.auth.signUp({ email, password }); if (error) throw error;
        setMsg('authMsg', data.session ? t('auth.created') : t('auth.confirm'));
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; setMsg('authMsg', '');
      }
    } catch (e) { setMsg('authMsg', explain(e), true); }
    finally { $('signInBtn').disabled = $('signUpBtn').disabled = false; }
  }

  // ------------------------------------------------------------------ inbox data
  async function loadItems() {
    if (!sb || !user) return;
    const { data, error } = await sb.from('inbox_items').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) { setMsg('sendMsg', explain(error), true); return; }
    const now = Date.now();
    const expired = (data || []).filter((i) => new Date(i.expires_at) < now);
    items = (data || []).filter((i) => !expired.includes(i));
    renderItems();
    if (expired.length) purge(expired);
  }
  async function purge(list) { // মেয়াদ-শেষ item ও ফাইল মোছা (অ্যাপ খুললে)
    try {
      const paths = list.filter((i) => i.file_path).map((i) => i.file_path);
      if (paths.length) await sb.storage.from(BUCKET).remove(paths);
      await sb.from('inbox_items').delete().in('id', list.map((i) => i.id));
      log('info', `Purged ${list.length} expired item(s)`);
    } catch (e) { log('warn', 'purge: ' + (e.message || e)); }
  }
  function addItem(row) {
    if (!row || items.some((i) => i.id === row.id)) return;
    items.unshift(row); items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); renderItems();
  }
  function removeItem(id) { items = items.filter((i) => i.id !== id); blobs.delete(id); renderItems(); }

  // ------------------------------------------------------------------ realtime
  function unsubscribe() { clearTimeout(resubTimer); live = false; if (chan && sb) { try { sb.removeChannel(chan); } catch (_) {} } chan = null; updateNet(); }
  function subscribe() {
    if (!sb || !user) return;
    clearTimeout(resubTimer);
    if (chan) { try { sb.removeChannel(chan); } catch (_) {} }
    chan = sb.channel('inbox-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox_items', filter: 'user_id=eq.' + user.id }, (p) => {
        const row = p.new; if (!row) return;
        const fresh = !items.some((i) => i.id === row.id); addItem(row);
        if (fresh && row.from_device !== deviceId) notifyNew(row);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'inbox_items' }, (p) => { if (p.old && p.old.id) removeItem(p.old.id); })
      .subscribe((s, err) => {
        log('info', 'Realtime: ' + s + (err ? ' ' + err.message : ''));
        live = s === 'SUBSCRIBED'; updateNet();
        if (live) { resubTries = 0; loadItems(); } // দেরিতে জাগলে মিস হওয়া item ধরতে
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
          const delay = Math.min(60000, 3000 * 2 ** Math.min(resubTries++, 4));
          resubTimer = setTimeout(subscribe, delay); // exponential backoff
        }
      });
  }

  // ------------------------------------------------------------------ render
  function hoursLeft(i) { return Math.floor((new Date(i.expires_at) - Date.now()) / 3600000); }
  function renderItems() {
    const box = $('itemList'); box.textContent = '';
    $('itemEmpty').classList.toggle('hidden', items.length > 0);
    for (const it of items) {
      const row = el('div', 'item xfer');
      const top = el('div', 'item-top');
      const who = it.from_device === deviceId ? t('item.you') : (it.from_name || '—');
      const h = hoursLeft(it);
      top.append(el('span', 'dir', it.kind === 'file' ? '📎' : '✎'), el('b', 'grow name', it.kind === 'file' ? it.file_name : who),
        el('small', 'muted', it.kind === 'file' ? fmtSize(it.file_size || 0) : ''));
      row.append(top);
      if (it.kind === 'text') row.append(el('div', 'text-body', it.body));
      const sub = el('div', 'item-sub');
      sub.append(el('span', 'muted', (it.kind === 'file' ? who + ' · ' : '') + new Date(it.created_at).toLocaleTimeString(I18N.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit' })),
        el('span', 'muted', h >= 1 ? t('item.left', { h }) : t('item.leftLess')));
      row.append(sub);
      const acts = el('div', 'item-actions');
      if (it.kind === 'text') {
        const c = el('button', 'secondary small', t('item.copy')); c.onclick = async () => { try { await navigator.clipboard.writeText(it.body); toast(t('item.copied')); } catch (_) { toast(t('item.copyFail'), true); } };
        acts.append(c);
      } else {
        const ready = blobs.has(it.id) && iosLike;
        const d = el('button', 'primary small', ready ? t('item.save') : t('item.download')); d.dataset.act = 'file'; d.onclick = () => fileAction(it, d);
        acts.append(d);
      }
      const del = el('button', 'ghost small', t('item.delete')); del.dataset.act = 'delete'; del.onclick = () => deleteItem(it);
      acts.append(del); row.append(acts); box.append(row);
    }
  }

  // ------------------------------------------------------------------ send text
  async function sendText() {
    const text = $('clipText').value;
    if (!text.trim()) return;
    if (text.length > MAX_TEXT) return setMsg('sendMsg', t('send.tooLong'), true);
    $('sendTextBtn').disabled = true;
    try {
      const { data, error } = await sb.from('inbox_items').insert({ kind: 'text', body: text, from_device: deviceId, from_name: deviceName }).select().single();
      if (error) throw error;
      $('clipText').value = ''; addItem(data); setMsg('sendMsg', t('send.sent'));
    } catch (e) { setMsg('sendMsg', explain(e), true); }
    finally { $('sendTextBtn').disabled = false; }
  }

  // ------------------------------------------------------------------ upload (XHR → progress পাওয়ার জন্য)
  let uploadChain = Promise.resolve();
  function queueFiles(list) { for (const f of list) uploadChain = uploadChain.then(() => uploadOne(f)).catch(() => {}); }

  function xhrUpload(up, file, path, token) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest(); up.xhr = xhr;
      xhr.open('POST', `${cfg.SUPABASE_URL}/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`);
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.setRequestHeader('apikey', cfg.SUPABASE_ANON_KEY);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) { up.pct = Math.floor(e.loaded / e.total * 100); renderUploads(); } };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = 'HTTP ' + xhr.status; try { const j = JSON.parse(xhr.responseText); msg = j.message || j.error || msg; } catch (_) {}
        const err = new Error(msg); err.code = String(xhr.status); reject(err);
      };
      xhr.onerror = () => reject(new Error('Failed to fetch'));
      xhr.onabort = () => { up.cancelled = true; reject(new Error('cancelled')); };
      xhr.send(file);
    });
  }

  async function uploadOne(file) {
    if (file.size > MAX_MB * 1048576) { setMsg('sendMsg', t('send.tooBig', { n: file.name, mb: MAX_MB }), true); return; }
    setMsg('sendMsg', '');
    const id = crypto.randomUUID(), path = `${user.id}/${id}`;
    const up = { id, name: file.name, size: file.size, pct: 0, xhr: null, cancelled: false };
    uploads.set(id, up); renderUploads();
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) throw new Error('JWT expired');
      await xhrUpload(up, file, path, session.access_token);
      const { data, error } = await sb.from('inbox_items').insert({ kind: 'file', file_path: path, file_name: safeName(file.name), file_size: file.size, mime: file.type || 'application/octet-stream', from_device: deviceId, from_name: deviceName }).select().single();
      if (error) { await sb.storage.from(BUCKET).remove([path]).catch(() => {}); throw error; }
      addItem(data); log('info', `Uploaded ${fmtSize(file.size)}`);
    } catch (e) {
      if (up.cancelled) setMsg('sendMsg', t('up.cancelled')); else setMsg('sendMsg', explain(e), true);
    } finally { uploads.delete(id); renderUploads(); }
  }

  const upEls = new Map();
  function renderUploads() {
    const box = $('uploadList');
    for (const [id, up] of uploads) {
      let row = upEls.get(id);
      if (!row) {
        row = el('div', 'item xfer'); const top = el('div', 'item-top'); const name = el('b', 'grow name'); const pct = el('small', 'muted');
        top.append(el('span', 'dir', '↑'), name, pct);
        const bar = el('div', 'bar'); const fill = el('i'); bar.append(fill);
        const cancel = el('button', 'ghost small'); cancel.onclick = () => { if (up.xhr) up.xhr.abort(); };
        const acts = el('div', 'item-actions'); acts.append(cancel);
        row.append(top, bar, acts); row._p = { name, pct, fill, cancel }; upEls.set(id, row); box.prepend(row);
      }
      row._p.name.textContent = up.name; row._p.pct.textContent = `${fmtSize(up.size)} · ${up.pct}%`; row._p.fill.style.width = up.pct + '%'; row._p.cancel.textContent = t('up.cancel');
    }
    for (const [id, row] of upEls) if (!uploads.has(id)) { row.remove(); upEls.delete(id); }
  }

  // ------------------------------------------------------------------ download / delete
  async function fileAction(it, btn) {
    try {
      let blob = blobs.get(it.id);
      if (!blob) {
        btn.disabled = true;
        const { data, error } = await sb.storage.from(BUCKET).download(it.file_path);
        btn.disabled = false;
        if (error || !data) { toast(t('item.gone'), true); log('warn', 'download: ' + ((error && error.message) || 'no data')); return; }
        blob = data; blobs.set(it.id, blob);
        if (iosLike) { renderItems(); toast(t('item.ready')); return; } // iOS: share-এর জন্য নতুন tap দরকার
      }
      const file = new File([blob], it.file_name, { type: it.mime || 'application/octet-stream' });
      if (iosLike && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast(explain(e), true); }
        return;
      }
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = it.file_name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { btn.disabled = false; toast(explain(e), true); }
  }
  async function deleteItem(it) {
    try {
      if (it.file_path) { const { error } = await sb.storage.from(BUCKET).remove([it.file_path]); if (error) log('warn', 'remove file: ' + error.message); }
      const { error } = await sb.from('inbox_items').delete().eq('id', it.id); if (error) throw error;
      removeItem(it.id);
    } catch (e) { toast(explain(e), true); }
  }

  // ------------------------------------------------------------------ notifications
  function notifyNew(row) {
    if (!settings.notify || !('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    const body = row.kind === 'file' ? t('notif.file', { n: row.file_name }) : t('notif.text');
    const show = (reg) => reg ? reg.showNotification('NOVA CONNECT', { body, icon: './icon-192.png', tag: 'nova-new' }) : new Notification('NOVA CONNECT', { body, icon: './icon-192.png' });
    try { if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(show).catch(() => show()); else show(); } catch (_) {}
  }
  $('notifyBtn').onclick = async () => {
    if (!('Notification' in window)) return setMsg('notifyMsg', t('notif.unsupported'), true);
    try { const p = await Notification.requestPermission(); setMsg('notifyMsg', p === 'granted' ? t('notif.on') : t('notif.denied'), p !== 'granted'); }
    catch (e) { setMsg('notifyMsg', explain(e), true); }
  };
  $('notifyChk').onchange = (e) => { settings.notify = e.target.checked; saveSettings(); };

  // ------------------------------------------------------------------ wire-up
  $('signInBtn').onclick = () => auth('in'); $('signUpBtn').onclick = () => auth('up');
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') auth('in'); });
  $('signOutBtn').onclick = async () => { await sb.auth.signOut(); };
  $('sendTextBtn').onclick = sendText;
  $('pasteBtn').onclick = async () => { try { $('clipText').value = await navigator.clipboard.readText(); setMsg('sendMsg', ''); } catch (_) { setMsg('sendMsg', t('send.pasteDenied'), true); } };
  $('fileInput').onchange = (e) => { queueFiles([...e.target.files]); e.target.value = ''; };
  const dz = $('dropZone');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) queueFiles([...e.dataTransfer.files]); });
  $('refreshBtn').onclick = () => { loadItems(); if (!live) subscribe(); };
  $('copyLogBtn').onclick = async () => { try { await navigator.clipboard.writeText(logs.join('\n')); toast(t('item.copied')); } catch (_) { toast(t('item.copyFail'), true); } };
  $('saveNameBtn').onclick = () => { const v = $('deviceNameInput').value.trim().slice(0, 40); if (!v) return; deviceName = v; store.set('deviceName', v); toast(t('set.saved')); };
  $('langSelect').onchange = (e) => { settings.lang = e.target.value; saveSettings(); applyLang(); };
  $('themeSelect').onchange = (e) => { settings.theme = e.target.value; saveSettings(); applyTheme(); };
  $('forgetBtn').onclick = async () => {
    if (!confirm(t('priv.forgetConfirm'))) return;
    try { Object.keys(localStorage).filter((k) => k.startsWith('nova.')).forEach((k) => localStorage.removeItem(k)); } catch (_) {}
    if (sb) await sb.auth.signOut(); location.reload();
  };

  // ------------------------------------------------------------------ service worker + update
  function initSW() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && window.__novaUpdating) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('./service-worker.js').then((reg) => {
      const show = () => $('updateBar').classList.remove('hidden');
      if (reg.waiting && navigator.serviceWorker.controller) show();
      reg.addEventListener('updatefound', () => { const nw = reg.installing; if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) show(); }); });
      $('updateBtn').onclick = () => { window.__novaUpdating = true; reg.waiting && reg.waiting.postMessage('SKIP_WAITING'); };
    }).catch((e) => log('warn', 'SW register failed: ' + e.message));
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    settings.lang = ['bn', 'en'].includes(settings.lang) ? settings.lang : 'bn';
    $('langSelect').value = settings.lang; $('themeSelect').value = settings.theme; $('notifyChk').checked = !!settings.notify;
    $('deviceNameInput').value = deviceName; $('versionText').textContent = 'NOVA CONNECT ' + VERSION;
    applyTheme(); applyLang(); initSW(); log('info', `NOVA CONNECT ${VERSION} — ${deviceName}`);
    if (!configured || !window.supabase) {
      setMsg('authMsg', !window.supabase ? t('err.sdk') : t('err.config'), true);
      $('signInBtn').disabled = $('signUpBtn').disabled = true; hideSplash(); return;
    }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    sb.auth.onAuthStateChange((_ev, session) => { // এখানে await/DB call নয় (deadlock এড়াতে)
      user = session ? session.user : null;
      setTimeout(() => { if (user) showApp(); else { items = []; blobs.clear(); showAuth(); } }, 0);
    });
    try { const { data: { session } } = await sb.auth.getSession(); if (session) { user = session.user; showApp(); } else showAuth(); }
    catch (e) { setMsg('authMsg', explain(e), true); showAuth(); }
    hideSplash();
  }
  function hideSplash() { setTimeout(() => { const s = $('splash'); s.classList.add('out'); setTimeout(() => s.remove(), 500); }, 600); }
  boot();
})();
