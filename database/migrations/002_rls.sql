-- =====================================================================
-- 002_rls.sql  |  Row Level Security
-- Run AFTER 001_schema.sql.
--
-- Model:
--   * manager     -> sees everything in their organization
--   * technician  -> sees only inspections they created
--   * Results tables (inspections, images, detections, anomalies, reports,
--     audit_logs, ai_models) are READ-ONLY for clients. Only the backend
--     (service_role key, which bypasses RLS) writes to them.
--   * service_role key lives ONLY in the backend/worker, never in React.
-- =====================================================================

-- ---------- Helper functions ----------
-- SECURITY DEFINER so they can read organization_members without recursing into its RLS.
create or replace function public.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_org_manager(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
      and m.role = 'manager'
  );
$$;

revoke execute on function public.is_org_member(uuid)  from public, anon;
revoke execute on function public.is_org_manager(uuid) from public, anon;
grant  execute on function public.is_org_member(uuid)  to authenticated;
grant  execute on function public.is_org_manager(uuid) to authenticated;

-- ---------- Table privileges (defense in depth) ----------
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

revoke insert, update, delete on
  public.inspections,
  public.inspection_images,
  public.detections,
  public.anomalies,
  public.inspection_reports,
  public.audit_logs,
  public.ai_models
from authenticated;

-- ---------- Enable RLS everywhere ----------
alter table public.profiles             enable row level security;
alter table public.organizations        enable row level security;
alter table public.organization_members enable row level security;
alter table public.solar_panels         enable row level security;
alter table public.ai_models            enable row level security;
alter table public.inspections          enable row level security;
alter table public.inspection_images    enable row level security;
alter table public.detections           enable row level security;
alter table public.anomalies            enable row level security;
alter table public.inspection_reports   enable row level security;
alter table public.audit_logs           enable row level security;

-- ---------- profiles ----------
-- A user sees their own profile and the profiles of people in their organizations.
-- (RLS on organization_members already limits the subquery to the caller's orgs.)
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (select 1 from public.organization_members m where m.user_id = profiles.id)
  );

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------- organizations ----------
-- Created by the backend (service_role). Members can read, managers can rename.
create policy "organizations_select" on public.organizations
  for select to authenticated
  using (public.is_org_member(id));

create policy "organizations_update" on public.organizations
  for update to authenticated
  using (public.is_org_manager(id))
  with check (public.is_org_manager(id));

-- ---------- organization_members ----------
-- The first manager of an organization is created by the backend (service_role).
create policy "members_select" on public.organization_members
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy "members_insert" on public.organization_members
  for insert to authenticated
  with check (public.is_org_manager(organization_id));

create policy "members_update" on public.organization_members
  for update to authenticated
  using (public.is_org_manager(organization_id))
  with check (public.is_org_manager(organization_id));

create policy "members_delete" on public.organization_members
  for delete to authenticated
  using (public.is_org_manager(organization_id));

-- ---------- solar_panels ----------
create policy "panels_select" on public.solar_panels
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy "panels_insert" on public.solar_panels
  for insert to authenticated
  with check (public.is_org_member(organization_id));

create policy "panels_update" on public.solar_panels
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

create policy "panels_delete" on public.solar_panels
  for delete to authenticated
  using (public.is_org_manager(organization_id));

-- ---------- ai_models ----------
create policy "ai_models_select" on public.ai_models
  for select to authenticated
  using (true);

-- ---------- inspections (read-only for clients) ----------
create policy "inspections_select" on public.inspections
  for select to authenticated
  using (
    public.is_org_manager(organization_id)
    or (public.is_org_member(organization_id) and created_by = (select auth.uid()))
  );

-- ---------- child tables: visible only if the parent inspection is visible ----------
-- The subquery runs under the caller's RLS, so it inherits the inspections policy above.
create policy "inspection_images_select" on public.inspection_images
  for select to authenticated
  using (exists (select 1 from public.inspections i where i.id = inspection_images.inspection_id));

create policy "detections_select" on public.detections
  for select to authenticated
  using (exists (select 1 from public.inspections i where i.id = detections.inspection_id));

create policy "anomalies_select" on public.anomalies
  for select to authenticated
  using (exists (select 1 from public.inspections i where i.id = anomalies.inspection_id));

create policy "inspection_reports_select" on public.inspection_reports
  for select to authenticated
  using (exists (select 1 from public.inspections i where i.id = inspection_reports.inspection_id));

-- ---------- audit_logs ----------
create policy "audit_logs_select" on public.audit_logs
  for select to authenticated
  using (organization_id is not null and public.is_org_manager(organization_id));
