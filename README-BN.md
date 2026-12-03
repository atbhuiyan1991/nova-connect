# NOVA CONNECT (সহজ সংস্করণ)

শুধু **GitHub Pages + Supabase**। দুই ডিভাইসে একই Email/Password দিয়ে Sign in করো। একটাতে পাঠালে অন্যটাতে Inbox-এ সঙ্গে সঙ্গে দেখা যায়।
Pairing, QR, WebRTC, TURN কিছুই নেই, নেটওয়ার্ক যা-ই হোক চলবে।

## সেটআপ (৩ ধাপ)

**১. Supabase (একবার)**
Supabase Dashboard → SQL Editor → New query → `migration-simple.sql`-এর পুরো লেখা paste → **Run**।
- কিছু মোছে না। বারবার চালালেও সমস্যা নেই।
- এটা Inbox টেবিল, প্রাইভেট `nova-files` bucket, নিরাপত্তা নিয়ম ও Realtime চালু করে।

**২. GitHub**
এই ZIP-এর সব ফাইল repository-র root-এ upload করো (একই নামের পুরোনো ফাইল বদলে যাবে)।
Settings → Pages → `main` / `(root)` → Save।

**৩. ব্যবহার**
- দুই ডিভাইসে লিংক খুলে একই অ্যাকাউন্টে Sign in।
- iPhone: Safari → Share → **Add to Home Screen**। Chromebook: Chrome-এ Install আইকন।

## GitHub থেকে মুছে ফেলার ফাইল (আর লাগবে না)
`transfer.js`, `migration-v2.sql`, `TURN-SETUP-BN.md`, `turn-credentials-index.ts`, `TESTING-BN.md` (পুরোনোটা)।
না মুছলেও ক্ষতি নেই, শুধু অপ্রয়োজনীয় পড়ে থাকবে।

## নিরাপত্তা
- প্রত্যেক ব্যবহারকারী শুধু নিজের Inbox ও নিজের ফোল্ডারের ফাইল দেখতে পায় (RLS)।
- **নিজের অ্যাকাউন্ট খোলা হয়ে গেলে** Supabase → Authentication → Sign In / Providers থেকে **"Allow new users to sign up" বন্ধ করে দাও**, যাতে অন্য কেউ অ্যাকাউন্ট খুলতে না পারে।
- `config.js`-এ শুধু publishable key আছে, `service_role` নেই।

## ⚠️ আগের নকশা থেকে যা বদলেছে (সৎভাবে)
- **ফাইল এখন সাময়িকভাবে Supabase Storage-এ থাকে** (আগে সরাসরি ডিভাইসে যেত)। bucket প্রাইভেট, শুধু তোমার অ্যাকাউন্ট পড়তে পারে। ফাইল এনক্রিপ্ট করা নয়, Supabase প্রশাসক চাইলে প্রযুক্তিগতভাবে দেখতে পারে। খুব গোপন ফাইল হলে ভেবে নিও।
- ২৪ ঘণ্টা পর item মুছে যায়। তবে মোছার কাজ **অ্যাপ খুললেই** হয়। দুই ডিভাইসই বন্ধ থাকলে ফাইল Storage-এ থেকে যায়। ফাইল পাওয়ার পর "মুছো" চাপলেই ভালো।
- ফাইল সীমা **৫০ MB**, ফ্রি প্ল্যানের নিয়মে। Dashboard-এ আসল সীমা দেখে নিও। Storage-এর মোট জায়গাও সীমিত (ফ্রি প্ল্যানে সাধারণত ১ GB), তাই পুরোনো ফাইল মুছে রাখো।
- দুই ডিভাইসে **একই অ্যাকাউন্ট** লাগে।

## iPhone-এ ফাইল সেভ
প্রথমে **Download** চাপো (ফাইল নামে), বোতাম **Save / Share** হয়ে গেলে আবার চাপো। তারপর Files বা Photos-এ রাখো।
(iOS শেয়ার-শিট সরাসরি ট্যাপ ছাড়া খুলতে দেয় না, তাই দুই ধাপ।)

## Notification
- অন্য ডিভাইস থেকে কিছু এলে জানাবে, যখন অ্যাপ background-এ আছে কিন্তু বন্ধ নয়। iPhone-এ Home Screen অ্যাপ হিসেবে খুলতে হয় (iOS 16.4+)।
- অ্যাপ সম্পূর্ণ বন্ধ থাকলে push আসে না (সার্ভার-পুশ লাগবে, এখানে নেই)। অ্যাপ খুললেই সব Inbox-এ পাবে।
- iPhone-এর SMS/WhatsApp notification Chromebook-এ আনা PWA দিয়ে সম্ভব নয় (Apple দেয় না)।

## সমস্যা হলে
- লাল error-এ "migration চালাও" → ধাপ ১ করো।
- Settings → Debug log কপি করে পাঠাও।
- নতুন version না এলে `service-worker.js`-এর `VERSION` বাড়াও।

## পরীক্ষা
`node tests/static-check.js` ও `node tests/e2e.mjs` (দুটি আসল Chromium, একই অ্যাকাউন্ট, নকল Supabase ব্যাকএন্ড)।
আসল Supabase RLS/Realtime/Storage, আসল iPhone/Chromebook এখনো পরীক্ষা হয়নি। তুমি প্রথম পরীক্ষা করবে।
