-- Säkerhetskoll 2026-12-04: admin-rättigheter kräver ett godkänt konto.
-- Tidigare kollade is_admin() bara role = 'admin'. Ett admin-konto som pausats, avslutats
-- eller står som pending behöll då full admin-behörighet i databasen (bl.a. visa personnummer,
-- ändra medlemmar, läsa inkorgen). Nu krävs status = 'approved', precis som för is_song_editor().
-- Nödstoppet påverkas inte: admin släpps fortfarande in när sajten är stängd.
-- Säker att köra om.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where m.id = auth.uid() and m.role = 'admin' and m.status = 'approved'
  );
$$;

-- Två policyer gjorde en egen rollkoll (role = 'admin') i stället för is_admin(). Byt till is_admin().
drop policy if exists events_admin_write on public.events;
create policy events_admin_write on public.events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists email_signatures_admin_all on public.email_signatures;
create policy email_signatures_admin_all on public.email_signatures
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Inspelningar: bara godkända medlemmar får skriva över sina egna filer (förut även avslutade).
drop policy if exists recordings_files_update_own on storage.objects;
create policy recordings_files_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'heavy-voices-recordings'
         and (storage.foldername(name))[1] = auth.uid()::text
         and public.is_approved_member())
  with check (bucket_id = 'heavy-voices-recordings'
         and (storage.foldername(name))[1] = auth.uid()::text
         and public.is_approved_member());

-- Kontroll (ska ge 0 rader: inga admin-konton som tappar behörighet oväntat)
-- select id, name, status from public.members where role = 'admin' and status <> 'approved';
