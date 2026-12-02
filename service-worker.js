/* NOVA CONNECT service worker
 * - App shell offline-এ চলে (HTML/CSS/JS/আইকন + দুটি pinned CDN script)
 * - Navigation: network-first (আপডেট দ্রুত আসে), ব্যর্থ হলে cache
 * - Supabase/API/Realtime/TURN কখনো cache হয় না; ফাইল বা pairing তথ্য কখনো cache হয় না
 * - নতুন version "waiting" থাকে; ব্যবহারকারী "আপডেট করো" চাপলে activate হয়
 * Version বদলালে (CACHE নাম) পুরোনো cache মুছে যায়।
 */
const VERSION = "2.0.0";
const CACHE = "nova-connect-v" + VERSION;
const CDN = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js",
  "https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"
];
const SHELL = [
  "./", "./index.html", "./style.css", "./config.js", "./manifest.webmanifest",
  "./js/app.js", "./js/transfer.js", "./js/i18n.js",
  "./assets/icon.svg", "./assets/icon-192.png", "./assets/icon-512.png",
  "./assets/icon-maskable-512.png", "./assets/apple-touch-icon.png", "./assets/favicon-32.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL); // একটিও না পেলে install ব্যর্থ হবে — ইচ্ছাকৃত, ভাঙা shell cache না করার জন্য
    // CDN script গুলো opaque হলেও cache হয়; ব্যর্থ হলে পরে runtime-এ cache হবে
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
  if (!sameOrigin && !CDN.includes(req.url)) return; // Supabase ইত্যাদি সরাসরি network-এ যায়

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh.ok) { const c = await caches.open(CACHE); c.put("./index.html", fresh.clone()); }
        return fresh;
      } catch (_) {
        return (await caches.match("./index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  // stale-while-revalidate
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: sameOrigin });
    const network = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()); return res; }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
