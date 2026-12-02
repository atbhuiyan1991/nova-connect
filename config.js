// NOVA CONNECT config — এই ফাইল public; এখানে শুধু Supabase URL ও publishable (anon) key থাকবে।
// কখনো service_role key, TURN secret বা password এখানে বসাবে না।
window.NOVA_CONFIG = {
  SUPABASE_URL: "https://ryyozicnwxcqemlufzzr.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_MsmvuYvCerlPcvZlZ0qgGQ_lysEDrb4",

  // ---- TURN (ঐচ্ছিক; এখনো চালু নয়) ----
  // ভিন্ন নেটওয়ার্ক/মোবাইল ডেটায় নির্ভরযোগ্য সংযোগের জন্য TURN দরকার হতে পারে।
  // সবচেয়ে নিরাপদ উপায়: Supabase Edge Function (supabase/functions/turn-credentials) deploy করে তার URL এখানে দাও।
  // Function সাময়িক (short-lived) credential ফেরত দেয়, তাই secret এই ফাইলে থাকে না।
  TURN_FUNCTION_URL: "",   // যেমন: "https://<project>.supabase.co/functions/v1/turn-credentials"

  // বিকল্প: নিজের/ফ্রি-টায়ার TURN-এর স্থির credential (public repo-তে সবাই দেখবে — এড়িয়ে চলাই ভালো)
  EXTRA_ICE_SERVERS: []
};
