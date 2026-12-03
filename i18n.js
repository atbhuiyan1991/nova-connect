/*
 * NOVA CONNECT — ভাষা (i18n)
 * নতুন ভাষা যোগ করতে: DICT-এ নতুন অবজেক্ট যোগ করো এবং index.html-এর #langSelect-এ একটি <option> বসাও।
 * HTML-এ: data-i18n="key" (টেক্সট), data-i18n-ph="key" (placeholder)   |   JS-এ: t('key', {var: value})
 */
(function (root) {
  'use strict';
  const DICT = {
    bn: {
      'brand.tag': 'PERSONAL DEVICE BRIDGE',
      'net.online': 'Online', 'net.live': 'Live', 'net.offline': 'Offline',
      'update.msg': 'নতুন সংস্করণ প্রস্তুত।', 'update.btn': 'আপডেট করো',
      'auth.eyebrow': 'SECURE ACCESS', 'auth.title': 'নিজের অ্যাকাউন্টে প্রবেশ', 'auth.private': 'Private',
      'auth.desc': 'দুই ডিভাইসেই একই Email/Password দিয়ে Sign in করো।',
      'auth.email': 'Email', 'auth.password': 'Password', 'auth.pwph': 'কমপক্ষে ৮ অক্ষর',
      'auth.signin': 'Sign in', 'auth.signup': 'Create account', 'auth.signout': 'Sign out',
      'auth.badEmail': 'সঠিক Email দাও।', 'auth.badPassword': 'Password কমপক্ষে ৮ অক্ষরের হতে হবে।',
      'auth.created': 'Account তৈরি হয়েছে।', 'auth.confirm': 'Account তৈরি হয়েছে। Email confirmation চালু থাকলে inbox থেকে verify করো।',
      'nav.inbox': 'Inbox', 'nav.settings': 'Settings',
      'send.eyebrow': 'SEND', 'send.title': 'পাঠাও', 'send.label': 'Text বা link', 'send.ph': 'এখানে লেখো বা Paste করো…',
      'send.text': 'Text পাঠাও', 'send.paste': 'Paste', 'send.drop': 'ফাইল এখানে ছাড়ো, অথবা', 'send.pick': 'ফাইল নির্বাচন করো',
      'send.hint': 'প্রতি ফাইল সর্বোচ্চ {mb} MB। ফাইল ২৪ ঘণ্টা পর নিজে মুছে যায়।',
      'send.sent': 'পাঠানো হয়েছে।', 'send.tooBig': '"{n}" অনেক বড় (সর্বোচ্চ {mb} MB)।', 'send.tooLong': 'Text অনেক বড় (সর্বোচ্চ ১,০০,০০০ অক্ষর)।',
      'send.pasteDenied': 'Clipboard পড়ার অনুমতি পাওয়া যায়নি। নিজে Paste করো।',
      'inbox.eyebrow': 'INBOX', 'inbox.title': 'Inbox', 'inbox.refresh': 'রিফ্রেশ', 'inbox.empty': 'এখনো কিছু নেই।',
      'inbox.note': 'দুই ডিভাইসের সবকিছু এখানে দেখা যায়। ২৪ ঘণ্টা পর নিজে মুছে যায়।',
      'item.you': 'এই ডিভাইস', 'item.left': '{h} ঘণ্টা বাকি', 'item.leftLess': '১ ঘণ্টার কম বাকি',
      'item.copy': 'Copy', 'item.copied': 'কপি হয়েছে।', 'item.copyFail': 'কপি করা যায়নি। নিজে সিলেক্ট করে কপি করো।',
      'item.download': 'Download', 'item.save': 'Save / Share', 'item.delete': 'মুছো',
      'item.ready': 'প্রস্তুত। এবার "Save / Share" চাপো।', 'item.gone': 'ফাইলটি আর নেই (মেয়াদ শেষ বা মুছে গেছে)।',
      'up.cancel': 'বাতিল', 'up.uploading': 'আপলোড হচ্ছে', 'up.cancelled': 'বাতিল করা হয়েছে।',
      'set.eyebrow': 'SETTINGS', 'set.title': 'সেটিংস', 'set.deviceName': 'এই ডিভাইসের নাম', 'set.save': 'সেভ', 'set.saved': 'সেভ হয়েছে।',
      'set.language': 'ভাষা', 'set.theme': 'থিম', 'set.dark': 'Dark', 'set.light': 'Light',
      'notif.eyebrow': 'NOTIFICATIONS', 'notif.title': 'Notification',
      'notif.desc': 'অন্য ডিভাইস থেকে কিছু এলে জানাবে (অ্যাপ background-এ থাকলে)। iPhone-এর SMS/WhatsApp notification Chromebook-এ আনা PWA দিয়ে সম্ভব নয়।',
      'notif.enable': 'Notification চালু করো', 'notif.chk': 'নতুন item এলে জানাও',
      'notif.on': 'Notification চালু হয়েছে।', 'notif.denied': 'অনুমতি দেওয়া হয়নি।',
      'notif.unsupported': 'এই ব্রাউজার Notification সমর্থন করে না। iPhone-এ আগে Home Screen-এ Add করে অ্যাপ হিসেবে খুলতে হবে (iOS 16.4+)।',
      'notif.text': 'নতুন text এসেছে।', 'notif.file': 'নতুন ফাইল: {n}',
      'priv.eyebrow': 'PRIVACY', 'priv.title': 'গোপনীয়তা',
      'priv.desc': 'ফাইল সাময়িকভাবে তোমার Supabase-এর প্রাইভেট Storage-এ থাকে; শুধু তোমার অ্যাকাউন্ট পড়তে পারে। ২৪ ঘণ্টা পর বা "মুছো" চাপলে মুছে যায়।',
      'priv.forget': 'এই ডিভাইসের তথ্য মুছো', 'priv.forgetConfirm': 'এই ডিভাইসের সংরক্ষিত তথ্য (নাম, সেটিংস) মুছে Sign out হবে। চালিয়ে যাবে?',
      'diag.eyebrow': 'DIAGNOSTICS', 'diag.title': 'Debug log', 'diag.copy': 'কপি', 'diag.note': 'এতে কোনো password বা token থাকে না।',
      'err.session': 'Login session শেষ। আবার Sign in করো।',
      'err.rls': 'Supabase অনুমতি দিচ্ছে না (RLS)। migration-simple.sql চালানো হয়েছে কিনা দেখো।',
      'err.migration': 'Supabase-এ প্রয়োজনীয় টেবিল/bucket নেই। migration-simple.sql চালাও।',
      'err.network': 'নেটওয়ার্ক সমস্যা। ইন্টারনেট সংযোগ দেখো।', 'err.tooBigServer': 'Supabase এই ফাইল নিল না (সাইজ সীমা)।',
      'err.sdk': 'Supabase library লোড হয়নি। ইন্টারনেট দরকার (প্রথমবার)।', 'err.config': 'config.js-এ Supabase URL/key ঠিক নেই।'
    },
    en: {
      'brand.tag': 'PERSONAL DEVICE BRIDGE',
      'net.online': 'Online', 'net.live': 'Live', 'net.offline': 'Offline',
      'update.msg': 'A new version is ready.', 'update.btn': 'Update',
      'auth.eyebrow': 'SECURE ACCESS', 'auth.title': 'Sign in to your account', 'auth.private': 'Private',
      'auth.desc': 'Sign in with the same email/password on both devices.',
      'auth.email': 'Email', 'auth.password': 'Password', 'auth.pwph': 'At least 8 characters',
      'auth.signin': 'Sign in', 'auth.signup': 'Create account', 'auth.signout': 'Sign out',
      'auth.badEmail': 'Enter a valid email.', 'auth.badPassword': 'Password must be at least 8 characters.',
      'auth.created': 'Account created.', 'auth.confirm': 'Account created. If email confirmation is on, verify from your inbox.',
      'nav.inbox': 'Inbox', 'nav.settings': 'Settings',
      'send.eyebrow': 'SEND', 'send.title': 'Send', 'send.label': 'Text or link', 'send.ph': 'Type or paste here…',
      'send.text': 'Send text', 'send.paste': 'Paste', 'send.drop': 'Drop files here, or', 'send.pick': 'Choose files',
      'send.hint': 'Up to {mb} MB per file. Files are removed automatically after 24 hours.',
      'send.sent': 'Sent.', 'send.tooBig': '"{n}" is too large (max {mb} MB).', 'send.tooLong': 'Text is too long (max 100,000 characters).',
      'send.pasteDenied': 'Clipboard read permission denied. Paste manually.',
      'inbox.eyebrow': 'INBOX', 'inbox.title': 'Inbox', 'inbox.refresh': 'Refresh', 'inbox.empty': 'Nothing here yet.',
      'inbox.note': 'Everything from both devices shows up here. Items disappear after 24 hours.',
      'item.you': 'this device', 'item.left': '{h} h left', 'item.leftLess': 'less than 1 h left',
      'item.copy': 'Copy', 'item.copied': 'Copied.', 'item.copyFail': 'Could not copy. Select and copy manually.',
      'item.download': 'Download', 'item.save': 'Save / Share', 'item.delete': 'Delete',
      'item.ready': 'Ready. Now tap "Save / Share".', 'item.gone': 'The file is gone (expired or deleted).',
      'up.cancel': 'Cancel', 'up.uploading': 'Uploading', 'up.cancelled': 'Cancelled.',
      'set.eyebrow': 'SETTINGS', 'set.title': 'Settings', 'set.deviceName': 'This device name', 'set.save': 'Save', 'set.saved': 'Saved.',
      'set.language': 'Language', 'set.theme': 'Theme', 'set.dark': 'Dark', 'set.light': 'Light',
      'notif.eyebrow': 'NOTIFICATIONS', 'notif.title': 'Notifications',
      'notif.desc': 'Tells you when something arrives from the other device (while the app is in the background). Showing iPhone SMS/WhatsApp notifications on the Chromebook is not possible with a PWA.',
      'notif.enable': 'Enable notifications', 'notif.chk': 'Notify me about new items',
      'notif.on': 'Notifications enabled.', 'notif.denied': 'Permission was not granted.',
      'notif.unsupported': 'This browser does not support notifications. On iPhone, first Add to Home Screen and open it as an app (iOS 16.4+).',
      'notif.text': 'New text received.', 'notif.file': 'New file: {n}',
      'priv.eyebrow': 'PRIVACY', 'priv.title': 'Privacy',
      'priv.desc': 'Files are held temporarily in your own Supabase private Storage; only your account can read them. They are deleted after 24 hours or when you tap Delete.',
      'priv.forget': 'Erase data on this device', 'priv.forgetConfirm': 'This erases saved data on this device (name, settings) and signs you out. Continue?',
      'diag.eyebrow': 'DIAGNOSTICS', 'diag.title': 'Debug log', 'diag.copy': 'Copy', 'diag.note': 'Contains no passwords or tokens.',
      'err.session': 'Your login session ended. Sign in again.',
      'err.rls': 'Supabase denied permission (RLS). Check that migration-simple.sql has been run.',
      'err.migration': 'Required table/bucket is missing in Supabase. Run migration-simple.sql.',
      'err.network': 'Network problem. Check your internet connection.', 'err.tooBigServer': 'Supabase rejected this file (size limit).',
      'err.sdk': 'Supabase library did not load. Internet is needed the first time.', 'err.config': 'Supabase URL/key in config.js is not valid.'
    }
  };
  let lang = 'bn';
  const api = {
    DICT,
    get lang() { return lang; },
    setLang(l) { lang = DICT[l] ? l : 'bn'; if (root.document) root.document.documentElement.lang = lang; },
    t(key, vars) {
      let s = (DICT[lang] && DICT[lang][key]) || DICT.en[key] || key;
      if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : '{' + k + '}'));
      return s;
    },
    apply() {
      const d = root.document; if (!d) return;
      d.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = api.t(n.dataset.i18n); });
      d.querySelectorAll('[data-i18n-ph]').forEach((n) => { n.setAttribute('placeholder', api.t(n.dataset.i18nPh)); });
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NovaI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
