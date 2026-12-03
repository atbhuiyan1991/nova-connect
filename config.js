// NOVA CONNECT config — এই ফাইল public; এখানে শুধু Supabase URL ও publishable (anon) key থাকবে।
// কখনো service_role key বা password এখানে বসাবে না।
window.NOVA_CONFIG = {
  SUPABASE_URL: "https://ryyozicnwxcqemlufzzr.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_MsmvuYvCerlPcvZlZ0qgGQ_lysEDrb4",
  BUCKET: "nova-files",
  MAX_FILE_MB: 50   // Supabase ফ্রি প্ল্যানে সাধারণত ৫০ MB-এর বেশি আপলোড হয় না (Dashboard-এ নিজে দেখে নিও)
};
