-- =====================================================================
-- 003_storage.sql  |  Private buckets + Storage policies
-- Run AFTER 002_rls.sql.
--
-- Storage policies are SEPARATE from table RLS. They do not inherit anything.
--
-- Path conventions (the first folder is always the organization):
--   originals : {organization_id}/{user_id}/{filename}        (uploaded by React, directly)
--   processed : {organization_id}/{inspection_id}/{filename}  (written by the worker)
--   results   : {organization_id}/{inspection_id}/{filename}  (written by the worker)
--
-- Originals are immutable for clients: insert + select only, no update/delete.
-- processed/results have NO write policies: only the backend (service_role) writes.
-- All buckets are private -> the UI shows images through short-lived signed URLs.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('originals', 'originals', false, 52428800, array['image/jpeg', 'image/png']),
  ('processed', 'processed', false, 52428800, array['image/jpeg', 'image/png', 'image/webp']),
  ('results',   'results',   false, 52428800, array['image/png', 'image/jpeg', 'application/pdf', 'application/json'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------- originals ----------
-- Upload: only into your own organization's folder, and only inside your own user folder.
create policy "originals_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'originals'
    and (storage.foldername(name))[1] in (
      select m.organization_id::text
      from public.organization_members m
      where m.user_id = (select auth.uid())
    )
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- Read: managers read the whole organization folder, technicians read only their own folder.
create policy "originals_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'originals'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or (storage.foldername(name))[1] in (
        select m.organization_id::text
        from public.organization_members m
        where m.user_id = (select auth.uid())
          and m.role = 'manager'
      )
    )
  );

-- ---------- processed + results (read only) ----------
-- Visible only if the matching inspection is visible to the caller (inspections RLS applies).
create policy "processed_results_select" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('processed', 'results')
    and exists (
      select 1
      from public.inspections i
      where i.id::text = (storage.foldername(name))[2]
        and i.organization_id::text = (storage.foldername(name))[1]
    )
  );
