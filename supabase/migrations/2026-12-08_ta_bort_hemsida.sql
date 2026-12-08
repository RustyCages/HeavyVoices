-- 2026-12-08_ta_bort_hemsida.sql
-- Tar bort den publika info-sajten (info.heavyvoices.se) och hemsideredigeraren helt.
-- Motsvarar 2026-11-22_hemsida.sql baklänges. OBS: raderar alla sidor, nyheter och bilder – går inte att ångra.
-- Går att köra om.

begin;

-- 1. Storage-policy och bilder
drop policy if exists hemsida_editor_write on storage.objects;
delete from storage.objects where bucket_id = 'heavy-voices-hemsida';
delete from storage.buckets where id = 'heavy-voices-hemsida';

-- 2. Tabeller (policyerna följer med)
drop table if exists public.site_posts;
drop table if exists public.site_pages;

-- 3. Redaktörsflagga och hjälpfunktion
drop function if exists public.is_site_editor();
alter table public.members drop column if exists redaktor;

commit;

-- Verifiering (ska ge 0 rader):
--   select to_regclass('public.site_pages'), to_regclass('public.site_posts');           → null, null
--   select 1 from storage.buckets where id = 'heavy-voices-hemsida';
--   select 1 from information_schema.columns where table_name = 'members' and column_name = 'redaktor';
