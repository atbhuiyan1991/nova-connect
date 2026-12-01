# NOVA CONNECT v1.0 — Setup Guide (বাংলা)

এটি তোমার নিজের iPhone ও Chromebook-এর জন্য একটি Web/PWA ভিত্তিক Device Bridge MVP।

## কী কাজ করে
- একই Supabase Auth account দিয়ে দুই ডিভাইসে Sign in
- Pairing Room তৈরি ও Room ID/QR link দিয়ে অন্য ডিভাইস Join
- WebRTC Data Channel দিয়ে সরাসরি ফাইল/ছবি পাঠানোর চেষ্টা
- Quick Text/Link পাঠানো
- Connection ও Transfer browser alert

## যা এখনো পারে না
- iPhone-এর Phone/SMS/WhatsApp বা অন্য অ্যাপের system notification পড়া/forward করা iOS-এর সাধারণ Web/PWA API দিয়ে সম্ভব নয়।
- এটি iPhone-কে Chromebook থেকে সম্পূর্ণ remote-control করে না।
- WebRTC-এর STUN-only সেটআপে কিছু Wi-Fi/Carrier/NAT-এ সংযোগ ব্যর্থ হতে পারে। নির্ভরযোগ্য cross-network ব্যবহারের জন্য পরে নিজস্ব/বিশ্বস্ত TURN server যোগ করতে হবে। TURN ব্যবহার করলে relay server সাময়িকভাবে encrypted traffic বহন করে, কিন্তু Supabase Storage-এ ফাইল জমা হয় না।
- v1.0-তে transfer resume, end-to-end file encryption layer, বড় ফাইলের streaming-to-disk এবং QR camera scanner এখনো নেই। প্রথমে ছোট ফাইল দিয়ে পরীক্ষা করো।

## A. Supabase তৈরি
1. Supabase-এ আলাদা নতুন Project বানাও: `nova-connect`। CTB-এর পুরোনো Project পরিবর্তন করবে না।
2. Dashboard > SQL Editor > New query খুলে `supabase/schema.sql`-এর সম্পূর্ণ SQL paste করে Run করো।
3. Dashboard > Project Settings > API থেকে Project URL এবং Publishable key (পুরোনো project হলে anon public key) কপি করো।
4. `config.js` ফাইলে placeholder দুটো বদলাও:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
5. **কখনোই** `service_role` বা Secret key `config.js`, GitHub বা browser code-এ দেবে না।
6. Authentication > Providers-এ Email provider চালু রাখো। Email confirmation চালু থাকলে account তৈরি করে inbox থেকে verify করো।
7. Authentication > URL Configuration-এ deploy করার পর GitHub Pages URL Redirect URLs-এ যোগ করো।
8. Realtime private channel authorization/policies সক্রিয় রাখো। SQL policy `realtime.messages`-এ private channel access সীমিত করে।

## B. GitHub-এ Upload
1. GitHub-এ `nova-connect` নামে Public repository তৈরি করো।
2. ZIP extract করে ভিতরের সব ফাইল repository-র root-এ upload করো। `assets` ও `supabase` folder-ও upload করবে।
3. GitHub > Settings > Pages > Build and deployment থেকে `Deploy from a branch` নির্বাচন করো।
4. Branch `main`, folder `/(root)` নির্বাচন করে Save করো।
5. Pages URL তৈরি হলে সেটি খুলে পরীক্ষা করো। `config.js`-এ সঠিক Supabase URL/key না থাকলে Sign in কাজ করবে না।

## C. প্রথম Pairing
1. GitHub Pages URL iPhone Safari এবং Chromebook Chrome—দুই জায়গায় খোলো।
2. দুই ডিভাইসেই একই Email/Password দিয়ে Sign in করো।
3. এক ডিভাইসে Create pairing room চাপো।
4. অন্য ডিভাইসে QR link খুলে অথবা Room ID paste করে Join room চাপো।
5. দুই ডিভাইস একই Room-এ থাকলে প্রথম ডিভাইসে Connect devices চাপো। Offer তৈরি হবে, অন্য ডিভাইস সেটি পেয়ে Answer পাঠাবে।
6. Connected দেখালে ছোট JPG বা TXT ফাইল পাঠিয়ে পরীক্ষা করো।

## Privacy ও নিরাপত্তা
- Public GitHub repository-তে frontend code সবাই দেখতে পাবে। তাই `config.js`-এ শুধু Supabase URL ও Publishable/anon key থাকবে।
- Supabase RLS policy ব্যবহার করা হয়েছে; Room row কেবল তার owner দেখতে/তৈরি/মুছতে পারবে।
- একই Auth account দুই ডিভাইসে ব্যবহার করো। Room ID-কে একা গোপনীয়তা বা authentication হিসেবে ধরবে না।
- Public source code-এ কখনো password, private key, service role key, TURN secret বা ব্যক্তিগত ফাইল রাখবে না।
- HTTPS (GitHub Pages) ব্যবহার করো।
- v1.0 হলো পরীক্ষামূলক MVP; সংবেদনশীল বা খুব বড় ফাইলের জন্য ব্যবহার করার আগে পরীক্ষা ও security review প্রয়োজন।

## Troubleshooting
- `Invalid API key`: config.js-এ Project URL ও Publishable/anon key ঠিক আছে কি না দেখো।
- `Email not confirmed`: inbox থেকে verify করো।
- Room not found: দুই ডিভাইসে একই account দিয়ে Sign in করো; SQL schema Run হয়েছে কি না দেখো।
- Realtime channel error: `schema.sql` সম্পূর্ণ Run হয়েছে এবং Realtime private channel policies আছে কি না দেখো।
- Connected না হলে: দুই ডিভাইসের browser খোলা রাখো; অন্য Wi-Fi বা hotspot দিয়ে পরীক্ষা করো। STUN-only সংযোগ সব নেটওয়ার্কে কাজ নাও করতে পারে।
- iPhone-এ PWA install: Safari > Share > Add to Home Screen।

---
NOVA CONNECT v1.0 MVP — Personal use starter package.
