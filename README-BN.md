# NOVA CONNECT v2.3.0 — সেটআপ গাইড (বাংলা)

iPhone ও Chromebook-এর মধ্যে নিজস্ব Device Bridge: Pairing, সরাসরি ফাইল ও Text পাঠানো, Auto-reconnect, PWA।
ফাইল **কখনো ক্লাউডে যায় না**; WebRTC DataChannel দিয়ে ডিভাইস থেকে ডিভাইসে যায়।

> ⚠️ এই সংস্করণ আমার পরিবেশে সিমুলেশন ও ব্রাউজার-টেস্টে পরীক্ষা হয়েছে, কিন্তু **তোমার আসল iPhone/Chromebook ও আসল Supabase-এ এখনো পরীক্ষা হয়নি**।
> কী পরীক্ষা হয়েছে আর কী হয়নি তা `TESTING-BN.md`-তে আলাদা করে লেখা আছে। প্রথমে ছোট ফাইল দিয়ে পরীক্ষা করো।


## v2.3.0 Diagnostics update
- Activity → Debug log-এ Pairing, Supabase Auth, Realtime, WebRTC DataChannel এবং File Transfer-এর ধাপ দেখা যাবে।
- Debug log একই browser tab-এর reload-এর পরও `sessionStorage` থেকে পুনরুদ্ধার হবে; সর্বোচ্চ সাম্প্রতিক ২০০টি entry রাখা হয়।
- JavaScript-এর uncaught error ও unhandled Promise rejection log হবে; Bearer/JWT ধরনের token pattern redact করা হয়।
- এই আপডেটটি diagnostics উন্নত করে; এটি নিজে Supabase migration চালায় না এবং TURN relay যোগ করে না। ভিন্ন নেটওয়ার্কে STUN-only সংযোগ ব্যর্থ হতে পারে।

## Repository-র বর্তমান ফাইল কাঠামো
এই commit-এ JavaScript ও icon ফাইলগুলো repository root-এ আছে; `js/`, `assets/`, `tests/` বা `supabase/functions/` ফোল্ডার ধরে নিও না।

```
index.html
style.css
config.js
manifest.webmanifest
service-worker.js
app.js
transfer.js
i18n.js
icon.svg
icon-192.png
icon-512.png
icon-maskable-512.png
apple-touch-icon.png
favicon-32.png
migration-v2.sql
migration-v2.1-security.sql
migration-v2.2-single-active-peer.sql
migration-v2.3-peer-claim-guard.sql
README-BN.md
TESTING-BN.md
```

## A. Supabase সেটআপ (একবার, ~৫ মিনিট)
শুধু **NOVA CONNECT-এর নিজের project** (`ryyozicnwxcqemlufzzr`) — অন্য project ছোঁবে না।
1. Supabase Dashboard → SQL Editor → New query।
2. `migration-v2.sql`-এর **পুরো লেখা** paste করে **Run** চাপো।
   - কোনো টেবিল/ডেটা মোছে না; বারবার চালালেও সমস্যা নেই।
   - পুরোনো `device_rooms` থাকলে নতুন কলাম যোগ করে ও খালি `room_code` পূরণ করে (এটাই আগের "room_code missing" ভুলের সমাধান)।
3. Authentication → Providers → Email চালু রাখো। (ইচ্ছে হলে প্রথমে Email confirmation বন্ধ রেখে পরীক্ষা করো।)
4. Authentication → URL Configuration → Site URL/Redirect-এ তোমার GitHub Pages URL দাও।
5. Realtime-এ আলাদা কিছু চালু করতে হয় না; migration-এর শেষ অংশ `realtime.messages`-এ private channel policy বসায়।

### আগে কেন ভুল হচ্ছিল (মূল কারণ)
| লক্ষণ | কারণ | সমাধান |
|---|---|---|
| `device_rooms` permission error | টেবিলে RLS policy/grant ছিল না (প্রজেক্টে SQL ফাইলই ছিল না) | migration-এ policy + grant |
| `room_code` missing | কলাম ছিল না / পুরোনো row-তে null | কলাম যোগ + backfill + unique index |
| Realtime `CHANNEL_ERROR` | private channel-এ `realtime.messages` policy ছিল না; user JWT সেট হচ্ছিল না | policy যোগ + `realtime.setAuth(access_token)` |
| Offer হারিয়ে যেত | Broadcast জমা থাকে না; অন্য ডিভাইস subscribe করার আগেই offer যেত | `hello` handshake: অন্য ডিভাইস সাবস্ক্রাইব করে hello দিলে তবেই offer |
| Send ব্যর্থ হলেও ধরা পড়ত না | `channel.send()` string (`"ok"`) ফেরত দেয়, কোড `{error}` পড়ছিল | ফলাফল ঠিকমতো যাচাই |
| PWA/Offline ভাঙা | আইকন `./assets/icon.svg` ছিল কিন্তু ফাইল রুটে ছিল → Service Worker install ব্যর্থ | পথ ঠিক + PNG আইকন |
| ফাইল ধীর/RAM-ভর্তি | প্রতি 8KB chunk JSON-এ সংখ্যার তালিকা হয়ে যেত (~৫ গুণ বড়), পুরো ফাইল RAM-এ | binary chunk + flow control |

## A2. Security Upgrade v2.1 — Pairing hardening

এই আপডেটটি মূল v2 migration-এর পরে অতিরিক্তভাবে প্রয়োগ করতে হবে।

1. Supabase Dashboard → SQL Editor → New query খোলো।
2. Repository-র `migration-v2.1-security.sql` ফাইলের সম্পূর্ণ SQL paste করে Run করো।
3. সফল হলে প্রতি authenticated account-এ rolling 15 মিনিটে সর্বোচ্চ 10টি pairing চেষ্টা হবে।
4. একই room-এ আগে নিবন্ধিত device ID অন্য account দিয়ে দখল বা পুনরায় assign করা যাবে না।

**গুরুত্বপূর্ণ:** এই migration এখনো Supabase-এ চালানো হয়নি। আগে SQL পড়ে সঠিক NOVA CONNECT project নিশ্চিত করো। এটি account-level rate limit; IP-level protection নয়। v2.2-তে active peer lease, session-bound signaling checks এবং Remove/Reject revocation যোগ হয়েছে; এগুলো কার্যকর করতে A3 migration চালাতে হবে। TURN এখনো আলাদা কাজ।

## A3. Security Upgrade v2.2 — Single Active Peer

এই আপডেটটি v2 এবং v2.1 migration-এর পরে চালাতে হবে।

1. Supabase Dashboard → SQL Editor → New query খোলো।
2. Repository-র `migration-v2.2-single-active-peer.sql` ফাইলের সম্পূর্ণ SQL paste করে Run করো।
3. সফল হলে একই room-এ এক সময়ে একটি approved member-এর active signaling lease থাকবে। অন্য approved device নতুন lease নিলে আগের session-এর signaling বার্তা অ্যাপ প্রত্যাখ্যান করবে।
4. Remove/Reject/Disconnect-এ lease revoke/release হবে; স্বাভাবিক reconnect-এ একই session নবায়ন হবে, মেয়াদ শেষ হলে নতুন lease নেওয়া যাবে; অন্য ডিভাইসের সক্রিয় lease দখল করে reconnect করা যাবে না; lease মেয়াদ শেষ হলে atomic reclaim হবে।
5. যাচাইয়ের জন্য SQL Editor-এ চালাও:

```sql
select to_regclass('public.nova_active_peers') as active_peer_table;
select
  has_function_privilege('authenticated','public.nova_claim_peer(uuid,text,text)','EXECUTE') as claim_granted,
  has_function_privilege('authenticated','public.nova_release_peer(uuid,text,text)','EXECUTE') as release_granted,
  has_function_privilege('authenticated','public.nova_revoke_peer(uuid,text)','EXECUTE') as revoke_granted,
  has_function_privilege('authenticated','public.nova_renew_peer(uuid,text,text)','EXECUTE') as renew_granted,
  has_function_privilege('authenticated','public.nova_reclaim_peer(uuid,text,text)','EXECUTE') as reclaim_granted;
```

**গুরুত্বপূর্ণ:** v2.2 migration-এর পরে v2.3 migration-টিও চালাতে হবে। v2.2-এর আগের claim function-এ অন্য approved device-এর live lease overwrite হওয়ার ঝুঁকি ছিল; v2.3 সেই takeover বন্ধ করে। নতুন migration GitHub-এ আছে, Supabase-এ চালানো এখনো বাকি। এটি database-backed active session lease এবং message-level session checks যোগ করে। এটি hardware-backed বা cryptographic device identity নয়—একই authenticated account-এর অনুমোদিত ডিভাইস-তালিকাই বিশ্বাসের ভিত্তি। আসল Supabase ও iPhone/Chromebook-এ পরীক্ষা না হওয়া পর্যন্ত production security হিসেবে ধরে নিও না।

## A4. Security Fix v2.3 — Active Peer Takeover বন্ধ

v2, v2.1 ও v2.2 migration-এর পরে এটি চালাও।

1. Supabase Dashboard → SQL Editor → New query।
2. `migration-v2.3-peer-claim-guard.sql`-এর সম্পূর্ণ SQL paste করে Run করো।
3. এটি নিশ্চিত করে যে অন্য device-এর live lease থাকলে নতুন device সেটি overwrite করতে পারবে না। একই device-এর renewal/reclaim চলবে; মেয়াদ শেষ lease নতুন approved device নিতে পারবে।
4. এই SQL এখনো Supabase-এ চালানো হয়নি। চালানোর আগে project name/URL NOVA CONNECT-এর কিনা যাচাই করো।

## B. GitHub Pages
1. Repository-র root-এ থাকা বর্তমান ফাইলগুলোই deploy হবে; এই commit-এ `js/`, `assets/`, `supabase/`, `tests/` folder নেই।
2. Settings → Pages → Deploy from a branch → `main` / `(root)` → Save।
3. কিছুক্ষণ পর `https://<user>.github.io/<repo>/` খোলো।
4. আপডেট দিলে `service-worker.js`-এর `VERSION` সংখ্যা বাড়াও; ব্যবহারকারী অ্যাপে "আপডেট করো" বার পাবে।

## C. iPhone-এ ইনস্টল
1. **Safari**-তে URL খোলো (Chrome নয়)।
2. Share → **Add to Home Screen** → Add।
3. Home Screen-এর NOVA আইকন থেকে খোলো (Standalone অ্যাপ)। iOS 16.4+ হলে এভাবে খুললে Notification অনুমতিও চাওয়া যায়।

## D. Chromebook-এ ইনস্টল
1. Chrome-এ URL খোলো → ঠিকানার ডানের **Install** আইকন (বা ⋮ → Cast, save and share → Install page as app)।
2. ফাইল গ্রহণের সময় Chrome "কোথায় সেভ করবে" জিজ্ঞেস করবে; ফাইল সরাসরি ডিস্কে লেখা হয় (RAM কম লাগে)।

## E. প্রথম Pairing
1. দুই ডিভাইসে Sign in করো (একই অ্যাকাউন্ট চাইলে একই, নয়তো আলাদা — দুটোই চলে)।
2. এক ডিভাইসে **Devices → Pairing session শুরু করো**: QR, লিংক ও ৮-অক্ষরের কোড আসবে (১৫ মিনিট খোলা থাকে)।
3. অন্য ডিভাইসে QR স্ক্যান (ফোনের Camera) / লিংক খোলো / কোড বসাও।
4. **একই অ্যাকাউন্ট** হলে স্বয়ংক্রিয় অনুমোদন। **ভিন্ন অ্যাকাউন্ট** হলে প্রথম ডিভাইসে "Approve" চাপতে হবে।
5. "Connected" দেখালে **Files** ও **Text** ট্যাব থেকে পাঠাও। পরে **Home → আগের session-এ ফিরে যাও** দিয়ে ২৪ ঘণ্টার মধ্যে আবার যুক্ত হওয়া যায়।

## নিরাপত্তা নকশা (সংক্ষেপে)
- Pairing কোড ৮ অক্ষর (৩১-অক্ষরের তালিকা, ~৪০ বিট), ১৫ মিনিটে মেয়াদ শেষ, ভিন্ন অ্যাকাউন্টের জন্য মালিকের Approve বাধ্যতামূলক।
- `device_room_members`-এ কেউ নিজে row ঢোকাতে পারে না; শুধু `join_room()` ফাংশন দিয়ে।
- Realtime: `lobby` চ্যানেলে pending+approved, `sig` চ্যানেলে (offer/ICE) শুধু approved/মালিক।
- ফাইল পাঠানোর আগে রিসিভারের "গ্রহণ" বাধ্যতামূলক; ফাইলের নাম sanitize করা; পাওয়া text কখনো HTML হিসেবে বসে না।
- Supabase-এ শুধু login, pairing metadata ও সাময়িক signaling বার্তা। ফাইল/text ক্লাউডে যায় না। মেয়াদোত্তীর্ণ room ১ ঘণ্টা পর পরিষ্কার হয় (অ্যাপ খুললে `nova_cleanup_expired()` চলে)।
- `config.js`-এ শুধু publishable key। `service_role` কোথাও নেই।
- **সীমা:** Realtime channel-এর join permission যোগ দেওয়ার সময় যাচাই হয়; আগে থেকে খোলা channel কিছু সময় থাকতে পারে। v2.2 অ্যাপ প্রতিটি signaling message-এর active lease/session যাচাই করে এবং Remove/Reject-এ lease revoke করে। তবুও approved account-এর device ID-ভিত্তিক পরিচয় cryptographic device signature নয়।
- **সীমা:** কোড অনুমান ঠেকাতে সার্ভার-সাইড rate limit নেই (কোড ছোট-মেয়াদি + Approve দিয়ে ঝুঁকি কমানো হয়েছে)।

## TURN (ভিন্ন নেটওয়ার্ক/মোবাইল ডেটা) — এখনো চালু নয়
- এখন শুধু Google STUN আছে। একই Wi-Fi-তে সাধারণত চলে; ভিন্ন নেটওয়ার্কে কিছু ক্ষেত্রে (কঠোর NAT/ক্যারিয়ার) **সংযোগ নাও হতে পারে**। তখন Home-এ "সংযোগের ধরন" দেখে বোঝা যাবে।
- চালু করতে: একটি TURN সেবা দরকার (যেমন Cloudflare Realtime TURN, Metered — এদের ফ্রি-টায়ার/মূল্য নিজে দেখে নিও)।
  1. `supabase/functions/turn-credentials/index.ts` দিয়ে Edge Function deploy করো (secret `TURN_KEY_ID`, `TURN_API_TOKEN` Supabase secrets-এ, কোডে নয়)।
  2. `config.js`-এ `TURN_FUNCTION_URL` বসাও।
- এই function লেখা হয়েছে কিন্তু **পরীক্ষা করা হয়নি**।

## Notification Bridge — গবেষণার ফল
| কী চাও | PWA দিয়ে? |
|---|---|
| NOVA নিজের alert (সংযোগ কাটা/ফেরা, ফাইল এল/শেষ) | ✅ সম্ভব — **যখন অ্যাপ background-এ কিন্তু বন্ধ নয়**। iPhone-এ Home Screen অ্যাপ হিসেবে খুলতে হয় (iOS 16.4+) |
| iOS বন্ধ থাকা অ্যাপে push | ❌ এখনকার কোডে নেই। এর জন্য Web Push সার্ভার (VAPID কী + পাঠানোর সার্ভার) লাগবে — আলাদা ইনফ্রা |
| iPhone-এর SMS/WhatsApp/কল notification Chromebook-এ দেখানো | ❌ **Apple অন্য অ্যাপের notification পড়তে দেয় না**; PWA দূরের কথা, সাধারণ native অ্যাপও পারে না |
| তবু চাইলে | Apple-এর ANCS (Bluetooth LE) ব্যবহার করে হার্ডওয়্যার/native অ্যাপ (যেমন স্মার্টওয়াচ পদ্ধতি) অথবা প্রতিটি মেসেজিং অ্যাপের নিজস্ব Web/Desktop সংস্করণ (WhatsApp Web, Messages for Web ইত্যাদি) |
কোনো নকল mirroring বানানো হয়নি।

## iOS-এর সীমাবদ্ধতা (সৎভাবে)
- Safari/Home Screen অ্যাপ background-এ গেলে বা ফোন লক হলে iOS তা স্থগিত করে; WebRTC সংযোগ কেটে যেতে পারে। অ্যাপ আবার সামনে আনলে স্বয়ংক্রিয় পুনঃসংযোগ চেষ্টা হয় (best-effort, **গ্যারান্টি নেই**)। চলমান ফাইল ট্রান্সফার কেটে গেলে "আবার পাঠাও" দিয়ে শুরু থেকে পাঠাতে হয় (resume নেই)।
- iPhone-এ ফাইল ডিস্কে স্ট্রিম করা যায় না (File System Access API নেই): গ্রহণ করা ফাইল সাময়িকভাবে RAM-এ থাকে। তাই iPhone-এ সর্বোচ্চ ~৩০০ MB গ্রহণ সীমা রাখা হয়েছে (iPhone 11 নিরাপদ রাখতে)। শেষে **Save / Share** চাপলে Files/Photos-এ রাখা যায়। Chromebook-এ এই সীমা নেই।
- ক্লিপবোর্ড নিজে নিজে sync হয় না (ব্রাউজার নিরাপত্তা); বোতাম চাপলে তবেই পড়া/লেখা হয়। iPhone Paste-এর আগে অনুমতি জিজ্ঞেস করে।
- iOS-এর জন্য আলাদা splash ছবি (apple-touch-startup-image) বানানো হয়নি; অ্যাপের ভেতরের লোডিং অ্যানিমেশন আছে।

## Troubleshooting
- Error বার্তায় "migration চালাও" → ধাপ A-২ করো।
- "Realtime সংযোগ হয়নি" → migration-এর শেষ অংশ (realtime.messages policy) চলেছে কিনা দেখো; Activity → Debug log কপি করে দেখো।
- Connected হয় না, শুধু "Connecting" → দুই ডিভাইস একই Wi-Fi-তে পরীক্ষা করো; ভিন্ন নেটওয়ার্কে TURN লাগতে পারে।
- নতুন version আসছে না → `service-worker.js`-এর `VERSION` বাড়াও; অ্যাপ বন্ধ করে খোলো।
- প্রথমবার ইন্টারনেট লাগে (Supabase ও QR library CDN থেকে আসে); এরপর অ্যাপ শেল অফলাইনেও খোলে, তবে pairing/transfer-এ ইন্টারনেট/LAN লাগে।
  (ইচ্ছে হলে ওই দুটি `.js` ফাইল নিজের repo-তে নামিয়ে `index.html`-এর লিংক বদলাতে পারো।)

## ভবিষ্যৎ রোডম্যাপ
Transfer resume (offset ধরে) · পুরো ফাইলের SHA-256 · Web Push (সার্ভারসহ) · অ্যাপের ভেতর QR scanner · Realtime কোড-অনুমান rate limit · TURN চালু · স্বয়ংক্রিয় Trusted-device তালিকা (account-স্তরের) · আরও ভাষা (`js/i18n.js`-এ নতুন অবজেক্ট যোগ করলেই হয়)।
