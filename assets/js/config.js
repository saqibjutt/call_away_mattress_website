/* Backend connection. The publishable key is safe in the browser:
 * Row Level Security in Supabase decides what it can read and write.
 * Leave supabaseUrl empty to run the site from the local catalog only.
 */
window.CAM = window.CAM || {};
window.CAM.config = {
  supabaseUrl: 'https://amihxoveuqqnershegid.supabase.co',
  supabaseKey: 'sb_publishable_L9xfIKVJsznwc1TEm5ssTQ_MXztl8aR',
  cacheSeconds: 60, // how long a visitor's browser reuses the catalog before asking again
};
