-- Call Away Mattress & Furniture Inc.: store name update. Safe to run again.
-- Sets the store name and legal name used on the website, receipts and admin.
update public.site_settings
   set value = value || '{"name": "Call Away Mattress & Furniture", "legalName": "Call Away Mattress & Furniture Inc.", "showroomName": "Call Away Mattress & Furniture Showroom"}'::jsonb
 where key = 'store';
update public.site_settings
   set value = jsonb_set(value, '{receiptFooter}', to_jsonb('Thank you for shopping at Call Away Mattress & Furniture. Keep this receipt for your warranty.'::text))
 where key = 'pos' and coalesce(value ->> 'receiptFooter', '') in ('', 'Thank you for shopping at Call Away Mattress. Keep this receipt for your warranty.');
