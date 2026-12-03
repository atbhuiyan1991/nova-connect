# NOVA CONNECT — টেস্ট রিপোর্ট ও চেকলিস্ট

> **Repository audit note (2026-12-03):** এই branch-এ `tests/` directory বা উল্লিখিত test scripts নেই। তাই নিচের ১৫/১৫, সব পাস এবং ২২/২২ ফলাফল বর্তমান repository থেকে পুনরায় চালানো/যাচাই করা যায়নি। এগুলোকে এই commit-এর verified test result হিসেবে ধরা যাবে না।

## ১. আমার পরিবেশে কী পরীক্ষা হয়েছে
| ধরন | কী | ফল |
|---|---|---|
| ✅ **স্বয়ংক্রিয় টেস্ট সফল** — `node tests/transfer.test.js` | ফাইল প্রোটোকল (নকল DataChannel জোড়ায়): ৩ MB ফাইল বাইট-বাই-বাইট মেলা, ০-বাইট ফাইল, Unicode text, Decline, Retry, দুই দিক থেকে Cancel, ইচ্ছাকৃত নষ্ট বাইট ধরা (CRC), সংযোগ কাটলে failed + Retry, ack-window (ack না পেলে ৮ MB-এর বেশি পাঠায় না) | ১৫/১৫ পাস |
| ✅ **স্বয়ংক্রিয় টেস্ট সফল** — `node tests/static-check.js` | HTML ID ↔ JS মিল (৬৯টি), বাংলা/English key সমান (১৯৮টি), Service Worker precache ফাইল আছে, আইকনের আসল মাপ, কোডে secret নেই | সব পাস |
| ✅ **ব্রাউজারে সিমুলেশন** — `node tests/e2e.mjs` | দুটি আসল Chromium (desktop + iPhone 11 আকার), **আসল WebRTC DataChannel**, আসল app.js: Login, Room তৈরি, ভুল কোডে error, লিংক খুলে auto-join, Approve, দুই দিকে Connected, ২.৫ MB ফাইল SHA-256 মিলেছে, Text দুই দিকে, XSS-নিরাপদ, Decline/Retry, ভাষা বদল, Disconnect | ২২/২২ পাস |
| ⚠️ **সিমুলেশন (মক)** | ওই E2E-তে Supabase-এর জায়গায় **নকল ব্যাকএন্ড** ছিল। অর্থাৎ আসল RLS, আসল Realtime policy, আসল Auth **পরীক্ষা হয়নি** | — |
| 🔍 **শুধু কোড-রিভিউ** | `migration-v2.sql`-এর নিরাপত্তা যুক্তি (RLS, SECURITY DEFINER, Realtime policy), Reconnect/backoff, Service Worker আপডেট প্রবাহ | চালিয়ে দেখা হয়নি |
| ❌ **আমার পরিবেশে পরীক্ষা অসম্ভব** | আসল iPhone Safari/Home Screen, ChromeOS, আসল Supabase, ভিন্ন নেটওয়ার্ক/মোবাইল ডেটা, TURN, নেটওয়ার্ক বদল, iOS লক/background আচরণ, Notification, PWA ইনস্টল, `showSaveFilePicker`, iOS Share Sheet | নিচের চেকলিস্ট |

## ২. তোমার আসল ডিভাইসে চেকলিস্ট (ক্রম মেনে)
**Supabase / Login**
- [ ] `migration-v2.sql` চালানোর সময় কোনো লাল error নেই
- [ ] Sign up → (দরকার হলে) email verify → Sign in, দুই ডিভাইসে
- [ ] Sign out করে আবার Sign in; পেজ রিফ্রেশে লগইন থাকে

**Pairing**
- [ ] Chromebook-এ "Pairing session শুরু" → QR + কোড + লিংক আসে
- [ ] iPhone Camera দিয়ে QR → লিংক খোলে → "অনুমোদনের অপেক্ষায়" বা (একই অ্যাকাউন্টে) সরাসরি এগোয়
- [ ] ভিন্ন অ্যাকাউন্টে Approve চাপলে দুই পাশে Connected
- [ ] ভুল কোডে পরিষ্কার error; ১৫ মিনিট পর নতুন ডিভাইস ঢুকতে পারে না
- [ ] Devices তালিকায় নাম দেখা যায়; Remove করলে আর যুক্ত হতে পারে না
- [ ] Activity → Debug log-এ `Realtime sig: SUBSCRIBED` দেখা যায় (CHANNEL_ERROR নয়)

**সংযোগ**
- [ ] একই Wi-Fi: Home-এ "সরাসরি (একই নেটওয়ার্ক)"
- [ ] iPhone মোবাইল ডেটা + Chromebook Wi-Fi: সংযোগ হয়? না হলে Home-এ কী দেখায়, log কপি করো (TURN লাগতে পারে)
- [ ] iPhone অ্যাপ বন্ধ না করে Safari/অ্যাপ ৩০ সেকেন্ড background → ফিরে এলে স্বয়ংক্রিয় পুনঃসংযোগ?
- [ ] Wi-Fi বন্ধ/চালু (বা Wi-Fi ↔ ডেটা বদল) → "আবার সংযোগ হচ্ছে (n/6)" → ফিরে আসে বা ৬ চেষ্টার পর "ব্যর্থ" + "এখনই আবার চেষ্টা" বোতাম
- [ ] Disconnect চাপলে অন্য পাশ "অপেক্ষায়" যায়, লুপ হয় না
- [ ] Home → "আগের session-এ ফিরে যাও" কাজ করে

**ফাইল (ছোট থেকে বড়)**
- [ ] iPhone → Chromebook: ছোট ছবি, PDF, ZIP; Chromebook "গ্রহণ" চাপলে Save dialog আসে
- [ ] Chromebook → iPhone: ছবি/PDF; গ্রহণ → "Save / Share" → Files বা Photos-এ রাখা যায়?
- [ ] একসাথে একাধিক ফাইল; Drag & Drop (Chromebook)
- [ ] ~৫০ MB, তারপর ~৫০০ MB (Chromebook-এ গ্রহণ); গতি ও % ঠিক দেখায়?
- [ ] iPhone-এ ৩০০ MB-এর বড় ফাইল গ্রহণ করতে গেলে পরিষ্কার error আসে
- [ ] চলমান ট্রান্সফারে "বাতিল" (দুই পাশ থেকে); সংযোগ কাটলে "ব্যর্থ" + "আবার পাঠাও"
- [ ] iPhone 11-এ বড় ফাইলে অ্যাপ ক্র্যাশ/রিলোড হয় কি না লক্ষ্য করো

**Text / Clipboard / Notification**
- [ ] দুই দিকে Text; "Clipboard থেকে Paste" iPhone-এ অনুমতি চায়; Copy কাজ করে
- [ ] Notification চালু → অ্যাপ background-এ রেখে অন্য ডিভাইস থেকে ফাইল/টেক্সট পাঠাও (iPhone-এ Home Screen অ্যাপ হিসেবে)

**PWA / Offline / UI**
- [ ] iPhone: Add to Home Screen → আইকন/নাম "NOVA" ঠিক; Standalone; notch/home-bar-এ কিছু ঢাকা পড়ে না
- [ ] Chromebook: Install → আলাদা উইন্ডোতে খোলে
- [ ] বিমান-মোড/অফলাইনে অ্যাপ খোলে (প্রথমবার অনলাইনে খোলার পর)
- [ ] `VERSION` বাড়িয়ে আপলোড → "নতুন সংস্করণ প্রস্তুত" বার → আপডেট করো
- [ ] ভাষা বাংলা ↔ English, Dark ↔ Light
- [ ] iPhone 11 ও Chromebook C204E-তে UI মসৃণ, ব্যাটারি অস্বাভাবিক খরচ হচ্ছে না (অ্যাপে ব্যাকগ্রাউন্ড লুপ বা heartbeat নেই)

## ৩. v2.2 Single Active Peer — এখনো বাস্তব Supabase-এ যাচাই বাকি

- [ ] Supabase-এ `migration-v2.2-single-active-peer.sql` চালানো হয়েছে; verification query-তে table ও পাঁচটি RPC privilege true।
- [ ] দুটি approved member থাকলে প্রথম ডিভাইস Connected করো; দ্বিতীয় ডিভাইস connect করলে প্রথমটির active session বন্ধ/অকার্যকর হয়।
- [ ] প্রথম ডিভাইসের পুরোনো signaling session দিয়ে Offer/Answer/ICE পাঠানো হলে তা গ্রহণ করা হয় না।
- [ ] দ্বিতীয় ডিভাইস Disconnect করলে lease release হয়; প্রথম ডিভাইস নতুন করে connect করতে পারে।
- [ ] Creator কোনো member Remove/Reject করলে তার lease revoke হয়।
- [ ] Member ও Creator উভয় দিক থেকে reconnect এবং page refresh/resume পরীক্ষা করো।
- [ ] Realtime reconnect-এর পর পুরোনো channel/session কোনোভাবেই active peer হিসেবে কাজ করে না।

**পরীক্ষার সীমা:** JavaScript syntax parse করা হয়েছে। এই মুহূর্তে আসল Supabase SQL, RLS/Realtime policy, concurrent device race, iPhone Safari বা ChromeOS-এ end-to-end পরীক্ষা চালানো হয়নি। v2.2-কে বাস্তবে নিরাপদ/সম্পূর্ণ বলা যাবে না যতক্ষণ না উপরের চেকলিস্ট পাস করে।


## ৪. v2.3 Active Peer Claim Guard — বাস্তব Supabase-এ যাচাই বাকি

- [ ] `migration-v2.3-peer-claim-guard.sql` চালানো হয়েছে।
- [ ] একটি approved device active lease নেওয়ার পর অন্য approved device claim করলে `peer_already_active` error পায়।
- [ ] আগের device lease release করলে বা lease ৯০ সেকেন্ড মেয়াদোত্তীর্ণ হলে দ্বিতীয় device claim করতে পারে।
- [ ] একই device reconnect/reclaim করলে স্বাভাবিক আচরণ বজায় থাকে।
- [ ] দুই ডিভাইসে একসঙ্গে claim করার race test করা হয়েছে; একটিমাত্র active lease থাকে।
- [ ] Creator-এর Remove/Reject এখনও active lease revoke করে।

**Audit finding:** v2.2-এর `nova_claim_peer()` conflict হলে বিদ্যমান lease নিঃশর্তে overwrite করত। v2.3-এ conflict update কেবল lease মেয়াদোত্তীর্ণ হলে অথবা একই device হলে হয়। এটি SQL code review-এ পাওয়া সমস্যা; migration চালানো বা runtime test করা হয়নি।

## v2.3.0 Diagnostics verification
- [ ] অ্যাপ খুললে version `v2.3.0` দেখা যায়।
- [ ] Activity → Debug log-এ `Environment`, Auth session এবং UI button click event দেখা যায়।
- [ ] Pairing শুরু করলে `Pairing: create room requested` / `Pairing: join requested` এবং পরের Supabase/Realtime ধাপ দেখা যায়।
- [ ] Pairing ব্যর্থ হলে `ERROR` বা `CHANNEL_ERROR`-এর কারণ log হয়।
- [ ] DataChannel open হলে `DataChannel open` এবং transfer শুরু হলে `File transfer` / `Transfer control` event দেখা যায়।
- [ ] Reload-এর পর একই tab-এ আগের debug log থাকে।
- [ ] iPhone Safari ↔ Chromebook Chrome-এ ছোট ফাইল দুই দিকেই পাঠিয়ে যাচাই করতে হবে।

**পরীক্ষার সীমা:** এই commit-এর পর GitHub Pages-এ deploy ও code-level checks করা গেলেও, আসল Supabase project, iPhone এবং Chromebook-এ live pairing/file transfer যাচাই না হওয়া পর্যন্ত সম্পূর্ণ সফল বলা যাবে না।
