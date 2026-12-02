/*
 * NOVA CONNECT — ভাষা (i18n)
 * নতুন ভাষা যোগ করতে: DICT-এ একটি নতুন অবজেক্ট (যেমন hi: {...}) যোগ করো, তারপর index.html-এর
 * #langSelect-এ একটি <option> বসাও। কোড বদলাতে হবে না।
 * HTML-এ:  data-i18n="key"  (টেক্সট)   data-i18n-ph="key"  (placeholder)
 * JS-এ:    t('key', {var: value})  →  "{var}" জায়গায় মান বসে
 */
(function (root) {
  'use strict';
  const DICT = {
    bn: {
      'brand.tag': 'PERSONAL DEVICE BRIDGE',
      'net.online': 'Online', 'net.offline': 'Offline',
      'update.msg': 'নতুন সংস্করণ প্রস্তুত।', 'update.btn': 'আপডেট করো',

      'auth.eyebrow': 'SECURE ACCESS', 'auth.title': 'নিজের অ্যাকাউন্টে প্রবেশ', 'auth.private': 'Private',
      'auth.desc': 'এই অ্যাকাউন্ট শুধু pairing অনুমোদনের জন্য। ফাইল কখনো ক্লাউডে যায় না।',
      'auth.email': 'Email', 'auth.password': 'Password', 'auth.pwph': 'কমপক্ষে ৮ অক্ষর',
      'auth.signin': 'Sign in', 'auth.signup': 'Create account', 'auth.signout': 'Sign out',
      'auth.badEmail': 'সঠিক Email দাও।', 'auth.badPassword': 'Password কমপক্ষে ৮ অক্ষরের হতে হবে।',
      'auth.created': 'Account তৈরি হয়েছে।', 'auth.confirm': 'Account তৈরি হয়েছে। Email confirmation চালু থাকলে inbox থেকে verify করো।',

      'nav.home': 'Home', 'nav.devices': 'Devices', 'nav.transfer': 'Files', 'nav.clipboard': 'Text', 'nav.activity': 'Activity', 'nav.settings': 'Settings',

      'home.eyebrow': 'DEVICE STATUS', 'home.thisDevice': 'এই ডিভাইস', 'home.otherDevice': 'অন্য ডিভাইস',
      'home.network': 'নেটওয়ার্ক', 'home.route': 'সংযোগের ধরন', 'home.last': 'শেষ সংযোগ',
      'home.disconnect': 'Disconnect', 'home.resume': 'আগের session-এ ফিরে যাও', 'home.reconnectNow': 'এখনই আবার চেষ্টা',
      'home.retrying': 'সংযোগ ফিরিয়ে আনার চেষ্টা চলছে ({s} সেকেন্ডে পরের চেষ্টা)…',
      'home.failedHelp': 'নিজে নিজে সংযোগ ফেরানো যায়নি। দুই ডিভাইসেই NOVA CONNECT খোলা আছে কিনা দেখো, তারপর "এখনই আবার চেষ্টা" চাপো। না হলে নতুন Pairing session নাও।',
      'home.sessionGone': 'আগের session আর বৈধ নয়। নতুন করে Pair করো।',

      'state.idle': 'সংযোগ নেই', 'state.waiting': 'অন্য ডিভাইসের অপেক্ষায়', 'state.pending': 'অনুমোদনের অপেক্ষায়',
      'state.connecting': 'সংযোগ হচ্ছে…', 'state.connected': 'সংযুক্ত — সরাসরি', 'state.reconnecting': 'আবার সংযোগ হচ্ছে', 'state.failed': 'সংযোগ ব্যর্থ',
      'pill.idle': 'Idle', 'pill.waiting': 'Waiting', 'pill.pending': 'Pending', 'pill.connecting': 'Connecting', 'pill.connected': 'Connected', 'pill.reconnecting': 'Retrying', 'pill.failed': 'Failed',
      'route.local': 'সরাসরি (একই নেটওয়ার্ক)', 'route.direct': 'সরাসরি (ইন্টারনেট)', 'route.relay': 'Relay (TURN সার্ভার দিয়ে)',

      'pair.eyebrow': 'PAIR', 'pair.title': 'ডিভাইস Pair করো',
      'pair.desc': 'এক ডিভাইসে Pairing session খোলো, অন্যটিতে QR/লিংক/কোড দিয়ে যোগ দাও।',
      'pair.create': 'Pairing session শুরু করো', 'pair.link': 'Pairing link', 'pair.copyCode': 'কোড কপি', 'pair.share': 'লিংক শেয়ার', 'pair.close': 'Session বন্ধ',
      'pair.created': 'Session তৈরি হয়েছে। অন্য ডিভাইসে QR/লিংক/কোড দিয়ে যোগ দাও।',
      'pair.expires': 'নতুন ডিভাইস যোগ দেওয়ার সময় বাকি: {t}', 'pair.joinClosed': 'নতুন ডিভাইস যোগ দেওয়ার সময় শেষ। নতুন session নাও।',
      'pair.closeConfirm': 'Session বন্ধ করলে সব যুক্ত ডিভাইসের অনুমতি মুছে যাবে। চালিয়ে যাবে?', 'pair.closed': 'Session বন্ধ হয়েছে।', 'pair.copied': 'কপি হয়েছে।',

      'join.eyebrow': 'JOIN', 'join.title': 'কোড দিয়ে যোগ দাও', 'join.label': 'Pairing code', 'join.btn': 'Join',
      'join.scanHint': 'QR স্ক্যান করতে ফোনের Camera অ্যাপ ব্যবহার করো; লিংক খুললেই কোড বসে যাবে।',
      'join.badCode': 'কোড ৮ অক্ষরের হতে হবে।', 'join.pending': 'অনুরোধ পাঠানো হয়েছে। অন্য ডিভাইসে "Approve" চাপলে সংযোগ শুরু হবে।',
      'join.approved': 'অনুমোদন পাওয়া গেছে। সংযোগ হচ্ছে…', 'join.rejected': 'অনুরোধ প্রত্যাখ্যান করা হয়েছে।', 'join.removed': 'এই session আর নেই বা ডিভাইসটি সরানো হয়েছে।',

      'members.eyebrow': 'TRUSTED', 'members.title': 'যুক্ত ডিভাইস', 'members.empty': 'এখনো কোনো ডিভাইস যুক্ত নয়।',
      'mem.pending': 'অনুমোদনের অপেক্ষায়', 'mem.approved': 'অনুমোদিত', 'mem.rejected': 'প্রত্যাখ্যাত', 'mem.removed': 'সরানো হয়েছে',
      'mem.approve': 'Approve', 'mem.reject': 'Reject', 'mem.remove': 'Remove', 'mem.request': '"{n}" যোগ দিতে চায়।',

      'xfer.eyebrow': 'DIRECT TRANSFER', 'xfer.title': 'ফাইল পাঠাও', 'xfer.nocloud': 'No cloud storage',
      'xfer.drop': 'ফাইল এখানে ছাড়ো, অথবা', 'xfer.pick': 'ফাইল নির্বাচন করো',
      'xfer.accept': 'গ্রহণ', 'xfer.decline': 'বাদ দাও', 'xfer.cancel': 'বাতিল', 'xfer.retry': 'আবার পাঠাও', 'xfer.share': 'Save / Share', 'xfer.download': 'Download',
      'xfer.notConnected': 'আগে দুই ডিভাইস সংযুক্ত করো।',
      'xfer.hintStream': 'ফাইল গ্রহণ করলে তুমি সেভ করার জায়গা বেছে নেবে; ফাইল সরাসরি ডিস্কে লেখা হয়, বড় ফাইলেও RAM কম লাগে।',
      'xfer.hintIos': 'iPhone-এ ফাইল গ্রহণ করলে তা সাময়িকভাবে RAM-এ জমে (সর্বোচ্চ ~{mb} MB)। শেষ হলে "Save / Share" দিয়ে Files বা Photos-এ রাখো। খুব বড় ভিডিও পাঠাতে iPhone থেকে পাঠানোই ভালো।',
      'xfer.hintMem': 'এই ব্রাউজার সরাসরি ডিস্কে সেভ সমর্থন করে না; ফাইল সাময়িকভাবে RAM-এ জমে।',
      'queue.eyebrow': 'QUEUE', 'queue.title': 'Transfer তালিকা', 'queue.clear': 'পরিষ্কার', 'queue.empty': 'কোনো transfer নেই।',
      'st.queued': 'সারিতে', 'st.waiting': 'অনুমোদনের অপেক্ষায়', 'st.pending': 'গ্রহণ করবে?', 'st.sending': 'পাঠানো হচ্ছে', 'st.receiving': 'আসছে',
      'st.done': 'সম্পন্ন', 'st.failed': 'ব্যর্থ', 'st.cancelled': 'বাতিল', 'st.rejected': 'প্রত্যাখ্যাত', 'st.savedDisk': 'ডিস্কে সেভ হয়েছে',
      'why.connection_lost': 'সংযোগ কেটে গেছে', 'why.not_connected': 'সংযুক্ত নয়', 'why.timeout': 'সময় শেষ', 'why.crc_mismatch': 'ফাইল নষ্ট (checksum মেলেনি)',
      'why.size_mismatch': 'সাইজ মেলেনি', 'why.size_overflow': 'বেশি data এসেছে', 'why.write_error': 'লিখতে সমস্যা', 'why.cancelled': 'বাতিল',

      'clip.eyebrow': 'CLIPBOARD BRIDGE', 'clip.title': 'Text পাঠাও', 'clip.label': 'Text বা link', 'clip.ph': 'এখানে লেখো বা Paste করো…',
      'clip.send': 'পাঠাও', 'clip.paste': 'Clipboard থেকে Paste',
      'clip.note': 'ব্রাউজার নিরাপত্তার কারণে clipboard নিজে নিজে sync হয় না; তুমি বোতাম চাপলে তবেই পড়া/লেখা হয়।',
      'clip.recvEyebrow': 'RECEIVED', 'clip.recvTitle': 'পাওয়া Text', 'clip.empty': 'এখনো কিছু আসেনি।',
      'clip.copy': 'Copy', 'clip.copied': 'কপি হয়েছে।', 'clip.copyFail': 'কপি করা যায়নি। নিজে সিলেক্ট করে কপি করো।', 'clip.got': 'নতুন text এসেছে।',
      'clip.sent': 'পাঠানো হয়েছে।', 'clip.tooLong': 'Text অনেক বড় (সর্বোচ্চ ১,০০,০০০ অক্ষর)।', 'clip.pasteDenied': 'Clipboard পড়ার অনুমতি পাওয়া যায়নি। নিজে Paste করো।',

      'act.eyebrow': 'ACTIVITY', 'act.title': 'ইতিহাস', 'act.clear': 'মুছো', 'act.empty': 'এখনো কিছু নেই।',
      'hist.conn': 'সংযোগ', 'hist.transfer': 'Transfer', 'hist.error': 'সমস্যা',
      'hist.connectedTo': '"{n}"-এর সাথে সংযুক্ত', 'hist.lost': 'সংযোগ কেটে গেছে', 'hist.gaveUp': 'স্বয়ংক্রিয় পুনঃসংযোগ থেমে গেছে', 'hist.disconnected': 'ডিসকানেক্ট করা হয়েছে', 'hist.peerLeft': 'অন্য ডিভাইস সংযোগ বন্ধ করেছে',
      'diag.eyebrow': 'DIAGNOSTICS', 'diag.title': 'Debug log', 'diag.copy': 'কপি', 'diag.note': 'এতে কোনো password বা token থাকে না।',

      'set.eyebrow': 'SETTINGS', 'set.title': 'সেটিংস', 'set.deviceName': 'এই ডিভাইসের নাম', 'set.save': 'সেভ', 'set.saved': 'সেভ হয়েছে।',
      'set.language': 'ভাষা', 'set.theme': 'থিম', 'set.dark': 'Dark', 'set.light': 'Light',
      'notif.eyebrow': 'NOTIFICATIONS', 'notif.title': 'Notification',
      'notif.desc': 'শুধু NOVA CONNECT-এর নিজের alert (সংযোগ, ফাইল)। iPhone-এর SMS/WhatsApp/ফোন notification পড়া বা Chromebook-এ দেখানো PWA দিয়ে সম্ভব নয়।',
      'notif.enable': 'Notification চালু করো', 'notif.conn': 'সংযোগ কাটলে/ফিরলে জানাও', 'notif.xfer': 'ফাইল আসলে/শেষ হলে জানাও',
      'notif.on': 'Notification চালু হয়েছে (অ্যাপ background-এ থাকলে দেখাবে)।', 'notif.denied': 'অনুমতি দেওয়া হয়নি।',
      'notif.unsupported': 'এই ব্রাউজার Notification সমর্থন করে না। iPhone-এ আগে Home Screen-এ Add করে অ্যাপ হিসেবে খুলতে হবে (iOS 16.4+)।',
      'notif.connected': 'ডিভাইস সংযুক্ত হয়েছে।', 'notif.lost': 'সংযোগ কেটে গেছে।', 'notif.incoming': '"{n}" পাঠানো হচ্ছে — গ্রহণ করবে?',
      'notif.received': '"{n}" পাওয়া গেছে।', 'notif.sent': '"{n}" পাঠানো সম্পন্ন।', 'notif.text': 'নতুন text এসেছে।',
      'priv.eyebrow': 'PRIVACY', 'priv.title': 'গোপনীয়তা',
      'priv.desc': 'ফাইল ও text সরাসরি ডিভাইস থেকে ডিভাইসে যায়। Supabase-এ শুধু login, pairing তথ্য ও সাময়িক সংযোগ-বার্তা থাকে।',
      'priv.forget': 'এই ডিভাইসের সংরক্ষিত তথ্য মুছো', 'priv.forgetConfirm': 'এই ডিভাইসের সব সংরক্ষিত তথ্য (নাম, ইতিহাস, সেটিংস) মুছে Sign out হবে। চালিয়ে যাবে?',

      'err.roomNotFound': 'কোড ভুল, অথবা session-এর সময় শেষ। অন্য ডিভাইসে নতুন session নিয়ে আবার চেষ্টা করো।',
      'err.session': 'Login session শেষ। আবার Sign in করো।',
      'err.rls': 'Supabase অনুমতি দিচ্ছে না (RLS)। supabase/migration-v2.sql চালানো হয়েছে কিনা দেখো।',
      'err.migration': 'Supabase-এ প্রয়োজনীয় টেবিল/ফাংশন নেই। supabase/migration-v2.sql চালাও।',
      'err.realtime': 'Realtime সংযোগ হয়নি। migration-এর Realtime policy চালানো হয়েছে কিনা দেখো।',
      'err.network': 'নেটওয়ার্ক সমস্যা। ইন্টারনেট সংযোগ দেখো।',
      'err.sdk': 'Supabase library লোড হয়নি। ইন্টারনেট দরকার (প্রথমবার)।', 'err.config': 'config.js-এ Supabase URL/key ঠিক নেই।',
      'err.busy': 'আরেকটি ফাইল আসছে। শেষ হলে আবার চেষ্টা করো।', 'err.toobig': 'এই ডিভাইসে {mb} MB-এর বড় ফাইল গ্রহণ করা যাবে না।'
    },
    en: {
      'brand.tag': 'PERSONAL DEVICE BRIDGE',
      'net.online': 'Online', 'net.offline': 'Offline',
      'update.msg': 'A new version is ready.', 'update.btn': 'Update',

      'auth.eyebrow': 'SECURE ACCESS', 'auth.title': 'Sign in to your account', 'auth.private': 'Private',
      'auth.desc': 'This account is only used to authorise pairing. Files never go to the cloud.',
      'auth.email': 'Email', 'auth.password': 'Password', 'auth.pwph': 'At least 8 characters',
      'auth.signin': 'Sign in', 'auth.signup': 'Create account', 'auth.signout': 'Sign out',
      'auth.badEmail': 'Enter a valid email.', 'auth.badPassword': 'Password must be at least 8 characters.',
      'auth.created': 'Account created.', 'auth.confirm': 'Account created. If email confirmation is on, verify from your inbox.',

      'nav.home': 'Home', 'nav.devices': 'Devices', 'nav.transfer': 'Files', 'nav.clipboard': 'Text', 'nav.activity': 'Activity', 'nav.settings': 'Settings',

      'home.eyebrow': 'DEVICE STATUS', 'home.thisDevice': 'This device', 'home.otherDevice': 'Other device',
      'home.network': 'Network', 'home.route': 'Connection type', 'home.last': 'Last connected',
      'home.disconnect': 'Disconnect', 'home.resume': 'Resume last session', 'home.reconnectNow': 'Retry now',
      'home.retrying': 'Trying to restore the connection (next attempt in {s}s)…',
      'home.failedHelp': 'Could not reconnect automatically. Make sure NOVA CONNECT is open on both devices, then tap "Retry now". Otherwise start a new pairing session.',
      'home.sessionGone': 'The previous session is no longer valid. Pair again.',

      'state.idle': 'Not connected', 'state.waiting': 'Waiting for other device', 'state.pending': 'Waiting for approval',
      'state.connecting': 'Connecting…', 'state.connected': 'Connected — direct', 'state.reconnecting': 'Reconnecting', 'state.failed': 'Connection failed',
      'pill.idle': 'Idle', 'pill.waiting': 'Waiting', 'pill.pending': 'Pending', 'pill.connecting': 'Connecting', 'pill.connected': 'Connected', 'pill.reconnecting': 'Retrying', 'pill.failed': 'Failed',
      'route.local': 'Direct (same network)', 'route.direct': 'Direct (internet)', 'route.relay': 'Relay (via TURN server)',

      'pair.eyebrow': 'PAIR', 'pair.title': 'Pair devices',
      'pair.desc': 'Open a pairing session on one device, then join from the other with the QR, link or code.',
      'pair.create': 'Start pairing session', 'pair.link': 'Pairing link', 'pair.copyCode': 'Copy code', 'pair.share': 'Share link', 'pair.close': 'Close session',
      'pair.created': 'Session created. Join from the other device with the QR, link or code.',
      'pair.expires': 'Time left for new devices to join: {t}', 'pair.joinClosed': 'The join window has closed. Start a new session.',
      'pair.closeConfirm': 'Closing the session removes access for all linked devices. Continue?', 'pair.closed': 'Session closed.', 'pair.copied': 'Copied.',

      'join.eyebrow': 'JOIN', 'join.title': 'Join with a code', 'join.label': 'Pairing code', 'join.btn': 'Join',
      'join.scanHint': 'To scan the QR, use the phone Camera app; opening the link fills in the code.',
      'join.badCode': 'The code must be 8 characters.', 'join.pending': 'Request sent. Tap "Approve" on the other device to start connecting.',
      'join.approved': 'Approved. Connecting…', 'join.rejected': 'The request was rejected.', 'join.removed': 'This session no longer exists or the device was removed.',

      'members.eyebrow': 'TRUSTED', 'members.title': 'Linked devices', 'members.empty': 'No devices linked yet.',
      'mem.pending': 'Waiting for approval', 'mem.approved': 'Approved', 'mem.rejected': 'Rejected', 'mem.removed': 'Removed',
      'mem.approve': 'Approve', 'mem.reject': 'Reject', 'mem.remove': 'Remove', 'mem.request': '"{n}" wants to join.',

      'xfer.eyebrow': 'DIRECT TRANSFER', 'xfer.title': 'Send files', 'xfer.nocloud': 'No cloud storage',
      'xfer.drop': 'Drop files here, or', 'xfer.pick': 'Choose files',
      'xfer.accept': 'Accept', 'xfer.decline': 'Decline', 'xfer.cancel': 'Cancel', 'xfer.retry': 'Retry', 'xfer.share': 'Save / Share', 'xfer.download': 'Download',
      'xfer.notConnected': 'Connect both devices first.',
      'xfer.hintStream': 'When you accept a file you choose where to save it; it is written straight to disk, so even large files use little RAM.',
      'xfer.hintIos': 'On iPhone, accepted files are held in RAM temporarily (up to ~{mb} MB). When done, use "Save / Share" to put them in Files or Photos. For very large videos, prefer sending from the iPhone.',
      'xfer.hintMem': 'This browser cannot save directly to disk; files are held in RAM temporarily.',
      'queue.eyebrow': 'QUEUE', 'queue.title': 'Transfers', 'queue.clear': 'Clear', 'queue.empty': 'No transfers.',
      'st.queued': 'Queued', 'st.waiting': 'Waiting for approval', 'st.pending': 'Accept?', 'st.sending': 'Sending', 'st.receiving': 'Receiving',
      'st.done': 'Done', 'st.failed': 'Failed', 'st.cancelled': 'Cancelled', 'st.rejected': 'Declined', 'st.savedDisk': 'Saved to disk',
      'why.connection_lost': 'connection lost', 'why.not_connected': 'not connected', 'why.timeout': 'timed out', 'why.crc_mismatch': 'file corrupted (checksum mismatch)',
      'why.size_mismatch': 'size mismatch', 'why.size_overflow': 'too much data received', 'why.write_error': 'write error', 'why.cancelled': 'cancelled',

      'clip.eyebrow': 'CLIPBOARD BRIDGE', 'clip.title': 'Send text', 'clip.label': 'Text or link', 'clip.ph': 'Type or paste here…',
      'clip.send': 'Send', 'clip.paste': 'Paste from clipboard',
      'clip.note': 'For browser security the clipboard is never synced automatically; it is only read or written when you tap a button.',
      'clip.recvEyebrow': 'RECEIVED', 'clip.recvTitle': 'Received text', 'clip.empty': 'Nothing received yet.',
      'clip.copy': 'Copy', 'clip.copied': 'Copied.', 'clip.copyFail': 'Could not copy. Select and copy manually.', 'clip.got': 'New text received.',
      'clip.sent': 'Sent.', 'clip.tooLong': 'Text is too long (max 100,000 characters).', 'clip.pasteDenied': 'Clipboard read permission denied. Paste manually.',

      'act.eyebrow': 'ACTIVITY', 'act.title': 'History', 'act.clear': 'Clear', 'act.empty': 'Nothing yet.',
      'hist.conn': 'Connection', 'hist.transfer': 'Transfer', 'hist.error': 'Problem',
      'hist.connectedTo': 'Connected to "{n}"', 'hist.lost': 'Connection lost', 'hist.gaveUp': 'Automatic reconnection stopped', 'hist.disconnected': 'Disconnected', 'hist.peerLeft': 'The other device closed the connection',
      'diag.eyebrow': 'DIAGNOSTICS', 'diag.title': 'Debug log', 'diag.copy': 'Copy', 'diag.note': 'Contains no passwords or tokens.',

      'set.eyebrow': 'SETTINGS', 'set.title': 'Settings', 'set.deviceName': 'This device name', 'set.save': 'Save', 'set.saved': 'Saved.',
      'set.language': 'Language', 'set.theme': 'Theme', 'set.dark': 'Dark', 'set.light': 'Light',
      'notif.eyebrow': 'NOTIFICATIONS', 'notif.title': 'Notifications',
      'notif.desc': 'Only NOVA CONNECT\'s own alerts (connection, files). Reading iPhone SMS/WhatsApp/call notifications or showing them on the Chromebook is not possible with a PWA.',
      'notif.enable': 'Enable notifications', 'notif.conn': 'Notify when connection drops/returns', 'notif.xfer': 'Notify about incoming/finished files',
      'notif.on': 'Notifications enabled (shown when the app is in the background).', 'notif.denied': 'Permission was not granted.',
      'notif.unsupported': 'This browser does not support notifications. On iPhone, first Add to Home Screen and open it as an app (iOS 16.4+).',
      'notif.connected': 'Device connected.', 'notif.lost': 'Connection lost.', 'notif.incoming': '"{n}" is being sent — accept?',
      'notif.received': '"{n}" received.', 'notif.sent': '"{n}" sent.', 'notif.text': 'New text received.',
      'priv.eyebrow': 'PRIVACY', 'priv.title': 'Privacy',
      'priv.desc': 'Files and text go directly between devices. Supabase only holds the login, pairing info and temporary connection messages.',
      'priv.forget': 'Erase saved data on this device', 'priv.forgetConfirm': 'This erases all saved data on this device (name, history, settings) and signs you out. Continue?',

      'err.roomNotFound': 'Wrong code, or the session has expired. Start a new session on the other device and try again.',
      'err.session': 'Your login session ended. Sign in again.',
      'err.rls': 'Supabase denied permission (RLS). Check that supabase/migration-v2.sql has been run.',
      'err.migration': 'Required tables/functions are missing in Supabase. Run supabase/migration-v2.sql.',
      'err.realtime': 'Realtime could not connect. Check that the Realtime policies from the migration are applied.',
      'err.network': 'Network problem. Check your internet connection.',
      'err.sdk': 'Supabase library did not load. Internet is needed the first time.', 'err.config': 'Supabase URL/key in config.js is not valid.',
      'err.busy': 'Another file is being received. Try again when it finishes.', 'err.toobig': 'This device cannot receive files larger than {mb} MB.'
    }
  };

  let lang = 'bn';
  const api = {
    DICT,
    get lang() { return lang; },
    setLang(l) { lang = DICT[l] ? l : 'bn'; if (root.document) root.document.documentElement.lang = lang; },
    has(key) { return !!(DICT[lang] && DICT[lang][key]) || !!DICT.en[key]; },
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
