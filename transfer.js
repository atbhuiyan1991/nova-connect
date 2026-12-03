/*
 * NOVA CONNECT — Transfer engine
 * WebRTC DataChannel-এর ওপর ফাইল ও টেক্সট পাঠানোর প্রোটোকল।
 *
 * প্রোটোকল:
 *   Control বার্তা = JSON string:  offer / accept / reject / end / done / cancel / ack / text
 *   ফাইলের data   = raw binary chunk (16 KiB), কোনো JSON/Base64 নেই
 *   Receiver "accept" না দেওয়া পর্যন্ত sender কিছু পাঠায় না (consent)
 *   Flow control  = dc.bufferedAmount + receiver ack window (receiver ধীর হলে sender থামে)
 *   Integrity     = পুরো ফাইলের CRC-32 + size মিলিয়ে দেখা (corruption ধরার জন্য)
 *
 * সীমাবদ্ধতা: transfer resume নেই; connection কেটে গেলে "Retry" ফাইল শুরু থেকে পাঠায়।
 */
(function (root) {
  'use strict';

  const CHUNK = 16 * 1024;          // Safari <-> Chrome-এ নিরাপদ message size
  const BLOCK = 256 * 1024;         // disk থেকে একবারে এতটুকু পড়ি
  const HIGH_WATER = 1024 * 1024;   // dc.bufferedAmount এর বেশি হলে থামি
  const LOW_WATER = 256 * 1024;
  const WINDOW = 8 * 1024 * 1024;   // receiver-এর ack ছাড়া সর্বোচ্চ এতটা পাঠাব
  const ACK_EVERY = 1024 * 1024;
  const OFFER_TIMEOUT = 120000;
  const MEM_LIMIT = 300 * 1024 * 1024; // File System Access API না থাকলে (iOS) RAM-এ রাখার সীমা
  const MAX_TEXT = 100000;

  // ---- CRC-32 (streaming) ----
  const TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8, prev) {
    let c = ~(prev || 0) >>> 0;
    for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return ~c >>> 0;
  }

  function safeName(name) {
    const n = String(name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(0, 120);
    return n || 'file';
  }

  /**
   * hooks: { t(key,vars), onChange(items[]), onText(text), toast(msg,isErr), notify(title,body), log(level,msg), canStream() }
   */
  function create(hooks) {
    hooks = hooks || {};
    const items = new Map();       // id -> item
    let dc = null;
    let wake = null;
    let queueRunning = false;
    const outQueue = [];
    let incomingId = null;         // একসাথে একটাই ইনকামিং ফাইল
    const decisions = new Map();   // id -> resolve(fn) (sender waiting)
    let tick = null;

    const uid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
    const log = (l, m) => hooks.log && hooks.log(l, m);

    function emit() {
      if (emit.pending) return;
      emit.pending = true;
      setTimeout(() => { emit.pending = false; hooks.onChange && hooks.onChange([...items.values()].reverse()); }, 120);
    }

    function startTick() {
      if (tick) return;
      tick = setInterval(() => {
        let active = false;
        const now = Date.now();
        for (const it of items.values()) {
          if (it.status === 'sending' || it.status === 'receiving') {
            active = true;
            const dt = (now - it.lastT) / 1000;
            if (dt > 0) { const inst = (it.done - it.lastDone) / dt; it.speed = it.speed ? it.speed * 0.6 + inst * 0.4 : inst; }
            it.lastT = now; it.lastDone = it.done;
          }
        }
        emit();
        if (!active) { clearInterval(tick); tick = null; }
      }, 500);
    }

    function sendJSON(obj) {
      if (!dc || dc.readyState !== 'open') throw new Error('not_connected');
      dc.send(JSON.stringify(obj));
      if (obj && ['offer','accept','reject','end','done','cancel','text'].includes(obj.k)) log('info', 'Transfer control: ' + obj.k);
    }

    function attach(channel) {
      dc = channel;
      log('info', 'Transfer engine attached to DataChannel (' + channel.readyState + ')');
      dc.binaryType = 'arraybuffer';
      dc.bufferedAmountLowThreshold = LOW_WATER;
      dc.onbufferedamountlow = () => wake && wake();
      dc.onmessage = (e) => { try { onMessage(e.data); } catch (err) { log('error', 'Transfer message handler: ' + ((err && err.message) || String(err))); } };
    }

    function detach(reason) {
      dc = null;
      for (const it of items.values()) {
        if (['waiting', 'sending', 'receiving', 'pending'].includes(it.status)) {
          if (it.writer) { try { it.writer.abort(); } catch (_) {} it.writer = null; }
          it.chunks = null;
          setStatus(it, 'failed', reason || 'connection_lost');
        }
      }
      for (const r of decisions.values()) r('lost');
      decisions.clear();
      incomingId = null;
      wake && wake();
    }

    function setStatus(it, status, reason) {
      it.status = status;
      it.reason = reason || '';
      if (['done', 'failed', 'cancelled', 'rejected'].includes(status)) it.endedAt = Date.now();
      emit();
      if (hooks.onStatus) hooks.onStatus(it);
    }

    // ---------------- SEND ----------------
    function sendFiles(fileList) {
      log('info', 'Transfer engine: adding ' + fileList.length + ' file(s) to queue');
      for (const file of fileList) {
        const it = { id: uid(), dir: 'out', name: file.name || 'file', size: file.size, mime: file.type || 'application/octet-stream',
          status: 'queued', done: 0, speed: 0, lastT: Date.now(), lastDone: 0, file, createdAt: Date.now() };
        items.set(it.id, it);
        outQueue.push(it);
      }
      emit();
      runQueue();
    }

    async function runQueue() {
      if (queueRunning) return;
      queueRunning = true;
      try {
        while (outQueue.length) {
          const it = outQueue.shift();
          if (it.status !== 'queued') continue;
          await runOut(it);
        }
      } finally { queueRunning = false; }
    }

    function waitDecision(it) {
      return new Promise((resolve) => {
        const to = setTimeout(() => { decisions.delete(it.id); resolve('timeout'); }, OFFER_TIMEOUT);
        decisions.set(it.id, (d) => { clearTimeout(to); decisions.delete(it.id); resolve(d); });
      });
    }

    function pause() {
      return new Promise((r) => { const to = setTimeout(r, 250); wake = () => { clearTimeout(to); wake = null; r(); }; });
    }

    async function runOut(it) {
      try {
        setStatus(it, 'waiting');
        sendJSON({ k: 'offer', id: it.id, name: it.name, size: it.size, mime: it.mime });
      } catch (_) { return setStatus(it, 'failed', 'not_connected'); }

      const d = await waitDecision(it);
      if (d !== 'accept') {
        return setStatus(it, d === 'reject' ? 'rejected' : d === 'cancel' ? 'cancelled' : 'failed', d === 'timeout' ? 'timeout' : d === 'lost' ? 'connection_lost' : '');
      }

      it.sent = 0; it.acked = 0; it.done = 0; it.lastT = Date.now(); it.lastDone = 0; it.speed = 0; it.startedAt = Date.now();
      setStatus(it, 'sending');
      startTick();
      let crc = 0;
      try {
        for (let off = 0; off < it.size; off += BLOCK) {
          const buf = await it.file.slice(off, Math.min(off + BLOCK, it.size)).arrayBuffer();
          for (let p = 0; p < buf.byteLength; p += CHUNK) {
            while (dc && dc.readyState === 'open' && !it.cancelled && (dc.bufferedAmount > HIGH_WATER || it.sent - it.acked > WINDOW)) await pause();
            if (it.cancelled) throw new Error('cancelled');
            if (!dc || dc.readyState !== 'open') throw new Error('connection_lost');
            const part = new Uint8Array(buf.slice(p, Math.min(p + CHUNK, buf.byteLength)));
            dc.send(part);
            crc = crc32(part, crc);
            it.sent += part.length;
            it.done = it.sent;
          }
        }
        const finished = waitDecision(it);
        sendJSON({ k: 'end', id: it.id, crc, size: it.size });
        const r = await finished; // 'done:ok' | 'done:<reason>' | 'cancel' | 'lost' | 'timeout'
        if (r === 'done:ok') { it.done = it.size; setStatus(it, 'done'); hooks.notify && hooks.notify('transfer', it.name); }
        else if (r === 'cancel') setStatus(it, 'cancelled');
        else setStatus(it, 'failed', r.startsWith('done:') ? r.slice(5) : r);
      } catch (e) {
        if (it.cancelled) setStatus(it, 'cancelled');
        else setStatus(it, 'failed', e.message === 'connection_lost' ? 'connection_lost' : e.message);
      }
    }

    // ---------------- RECEIVE ----------------
    function onMessage(data) {
      if (typeof data === 'string') {
        let m;
        try { m = JSON.parse(data); } catch (_) { return; }
        if (!m || typeof m.k !== 'string') return;
        handleControl(m);
      } else if (data instanceof ArrayBuffer) {
        onChunk(data);
      } else if (data && data.buffer instanceof ArrayBuffer) {
        onChunk(data.buffer);
      }
    }

    function handleControl(m) {
      if (m.k === 'text') {
        if (typeof m.text === 'string') hooks.onText && hooks.onText(m.text.slice(0, MAX_TEXT));
      } else if (m.k === 'offer') {
        log('info', 'Incoming file offer: ' + safeName(m.name) + ' (' + Number(m.size || 0) + ' bytes)');
        const size = Number(m.size);
        if (!m.id || typeof m.id !== 'string' || !Number.isFinite(size) || size < 0) return;
        const fresh = { id: m.id, dir: 'in', name: safeName(m.name), size, mime: String(m.mime || 'application/octet-stream').slice(0, 100),
          status: 'pending', done: 0, speed: 0, lastT: Date.now(), lastDone: 0, createdAt: Date.now() };
        // Sender "Retry" করলে একই id আসে: পুরোনো object-ই রিসেট করি, যাতে UI-র সারি (যা এই object ধরে আছে) ঠিকমতো আপডেট হয়
        const old = items.get(m.id);
        let it = fresh;
        if (old && old.dir === 'in' && ['failed', 'cancelled', 'rejected'].includes(old.status)) {
          if (old.url) URL.revokeObjectURL(old.url);
          for (const k of Object.keys(old)) delete old[k];
          Object.assign(old, fresh); it = old;
        } else items.set(it.id, it);
        emit();
        hooks.notify && hooks.notify('incoming', it.name);
      } else if (m.k === 'accept' || m.k === 'reject') {
        log('info', 'Remote file decision: ' + m.k);
        const r = decisions.get(m.id); if (r) r(m.k);
      } else if (m.k === 'ack') {
        const it = items.get(m.id);
        if (it && it.dir === 'out') { it.acked = Math.max(it.acked || 0, Number(m.n) || 0); wake && wake(); }
      } else if (m.k === 'done') {
        log('info', 'Remote completed file transfer: ' + (m.ok ? 'success' : 'failed'));
        const r = decisions.get(m.id); if (r) r(m.ok ? 'done:ok' : 'done:' + String(m.reason || 'failed').slice(0, 60));
      } else if (m.k === 'end') {
        finishIn(m);
      } else if (m.k === 'cancel') {
        const it = items.get(m.id);
        if (!it) return;
        if (it.dir === 'out') { it.cancelled = true; const r = decisions.get(m.id); if (r) r('cancel'); wake && wake(); }
        else abortIn(it, 'cancelled');
      }
    }

    // Receiver: ব্যবহারকারীর click থেকেই চালাতে হবে (showSaveFilePicker user gesture চায়)
    async function accept(id) {
      const it = items.get(id);
      if (!it || it.dir !== 'in' || it.status !== 'pending') return;
      if (incomingId) { hooks.toast && hooks.toast(hooks.t('err.busy'), true); return; }
      it.crc = 0; it.recv = 0; it.lastAck = 0; it.chain = Promise.resolve(); it.err = null;

      if (hooks.canStream && hooks.canStream() && root.showSaveFilePicker) {
        try {
          const handle = await root.showSaveFilePicker({ suggestedName: it.name });
          it.writer = await handle.createWritable();
          it.mode = 'disk';
        } catch (e) {
          if (e && e.name === 'AbortError') return reject(id); // ব্যবহারকারী Save dialog বাতিল করেছে
          log('warn', 'File picker unavailable, using memory: ' + (e && e.message));
        }
      }
      if (!it.writer) {
        if (it.size > MEM_LIMIT) {
          hooks.toast && hooks.toast(hooks.t('err.toobig', { mb: Math.round(MEM_LIMIT / 1048576) }), true);
          return reject(id);
        }
        it.chunks = [];
        it.mode = 'memory';
      }
      if (!dc || dc.readyState !== 'open') return setStatus(it, 'failed', 'not_connected');
      incomingId = id;
      it.startedAt = Date.now();
      setStatus(it, 'receiving');
      startTick();
      try { sendJSON({ k: 'accept', id }); } catch (_) { abortIn(it, 'not_connected'); }
    }

    function reject(id) {
      const it = items.get(id);
      if (!it || it.dir !== 'in') return;
      try { sendJSON({ k: 'reject', id }); } catch (_) {}
      setStatus(it, 'rejected');
    }

    function onChunk(buf) {
      const it = incomingId && items.get(incomingId);
      if (!it || it.status !== 'receiving') return;
      const u8 = new Uint8Array(buf);
      it.recv += u8.length;
      if (it.recv > it.size) return abortIn(it, 'size_overflow', true);
      it.crc = crc32(u8, it.crc);
      it.done = it.recv;
      if (it.writer) {
        it.chain = it.chain.then(() => it.writer.write(u8)).catch((e) => { it.err = e; });
      } else {
        it.chunks.push(u8);
      }
      if (it.recv - it.lastAck >= ACK_EVERY) {
        it.lastAck = it.recv;
        const n = it.recv;
        // disk-এ লেখা শেষ হলে তবেই ack (ধীর disk হলে sender থামবে)
        it.chain.then(() => { try { sendJSON({ k: 'ack', id: it.id, n }); } catch (_) {} });
      }
    }

    async function finishIn(m) {
      const it = items.get(m.id);
      if (!it || it.dir !== 'in' || it.status !== 'receiving') return;
      let ok = true, reason = '';
      try { await it.chain; } catch (_) {}
      if (it.err) { ok = false; reason = 'write_error'; }
      else if (it.recv !== it.size || Number(m.size) !== it.size) { ok = false; reason = 'size_mismatch'; }
      else if ((it.crc >>> 0) !== (Number(m.crc) >>> 0)) { ok = false; reason = 'crc_mismatch'; }

      if (ok) {
        try {
          if (it.writer) { await it.writer.close(); it.writer = null; }
          else {
            it.blob = new Blob(it.chunks, { type: it.mime });
            it.url = URL.createObjectURL(it.blob);
            it.chunks = null;
          }
        } catch (e) { ok = false; reason = 'write_error'; }
      }
      if (!ok) { if (it.writer) { try { await it.writer.abort(); } catch (_) {} it.writer = null; } it.chunks = null; }
      incomingId = null;
      try { sendJSON({ k: 'done', id: it.id, ok, reason }); } catch (_) {}
      if (ok) { it.done = it.size; setStatus(it, 'done'); hooks.notify && hooks.notify('received', it.name); }
      else setStatus(it, 'failed', reason);
    }

    function abortIn(it, reason, tellPeer) {
      if (it.writer) { try { it.writer.abort(); } catch (_) {} it.writer = null; }
      it.chunks = null;
      if (incomingId === it.id) incomingId = null;
      if (tellPeer) { try { sendJSON({ k: 'cancel', id: it.id }); } catch (_) {} }
      setStatus(it, reason === 'cancelled' ? 'cancelled' : 'failed', reason === 'cancelled' ? '' : reason);
    }

    // ---------------- Actions ----------------
    function cancel(id) {
      const it = items.get(id);
      if (!it) return;
      if (it.dir === 'out') {
        if (it.status === 'queued') { setStatus(it, 'cancelled'); return; }
        it.cancelled = true;
        try { sendJSON({ k: 'cancel', id }); } catch (_) {}
        const r = decisions.get(id); if (r) r('cancel');
        wake && wake();
      } else if (it.status === 'pending') {
        reject(id);
      } else if (it.status === 'receiving') {
        abortIn(it, 'cancelled', true);
      }
    }

    function retry(id) {
      const it = items.get(id);
      if (!it || it.dir !== 'out' || !['failed', 'cancelled', 'rejected'].includes(it.status)) return;
      it.cancelled = false; it.done = 0; it.sent = 0; it.acked = 0; it.speed = 0; it.reason = '';
      setStatus(it, 'queued');
      outQueue.push(it);
      runQueue();
    }

    function sendText(text) {
      text = String(text || '');
      if (!text.trim()) return false;
      if (text.length > MAX_TEXT) throw new Error('text_too_long');
      sendJSON({ k: 'text', text });
      return true;
    }

    function clearFinished() {
      for (const [id, it] of items) {
        if (['done', 'failed', 'cancelled', 'rejected'].includes(it.status)) {
          if (it.url) URL.revokeObjectURL(it.url);
          items.delete(id);
        }
      }
      emit();
    }

    return { attach, detach, sendFiles, sendText, accept, reject, cancel, retry, clearFinished, items, _onMessage: onMessage };
  }

  const api = { create, crc32, safeName, CHUNK, MEM_LIMIT, MAX_TEXT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NovaTransfer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
