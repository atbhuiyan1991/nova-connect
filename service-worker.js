/* NOVA CONNECT service worker
 * - অ্যাপ শেল অফলাইনে খোলে (HTML/CSS/JS/আইকন + pinned Supabase SDK)
 * - Navigation: network-first; Supabase API/Storage/Realtime কখনো cache হয় না
 * - নতুন version "waiting" থাকে; "আপডেট করো" চাপলে activate হয়
 * আপডেট দিলে নিচের VERSION বাড়াও। */
const VERSION = "3.0.0";
const CACHE = "nova-connect-v" + VERSION;
const CDN = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"];
const SHELL = ["./", "./index.html", "./style.css", "./config.js", "./i18n.js", "./app.js", "./manifest.webmanifest",
  "./icon.svg", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png", "./favicon-32.png"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await Promise.all(CDN.map((u) => fetch(new Request(u, { mode: "no-cors" })).then((r) => cache.put(u, r)).catch(() => {})));
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("nova-connect-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CDN.includes(req.url)) return;
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try { const fresh = await fetch(req); if (fresh.ok) (await caches.open(CACHE)).put("./index.html", fresh.clone()); return fresh; }
      catch (_) { return (await caches.match("./index.html")) || (await caches.match("./")) || Response.error(); }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: sameOrigin });
    const network = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()); return res; }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
