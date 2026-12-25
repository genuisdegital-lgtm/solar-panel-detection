-- =====================================================================
-- 008_reports.sql  |  PDF reports (phase 5)
-- Run AFTER 001..007. Safe to re-run.
--
-- One report per inspection (immutable once the inspection is completed, so
-- the PDF is deterministic). Lifecycle:  pending -> processing -> ready | failed
-- The PDF itself lives in the private bucket 'results'.
--
-- Functions (SECURITY DEFINER, empty search_path, service_role ONLY):
--   request_report         create the row (idempotent) or re-open a failed one
--   claim_report           pending -> processing (race-free)
--   complete_report        processing -> ready
--   fail_report            processing -> failed, or back to pending for a retry
--   list_stale_reports     jobs the sweeper must re-send
--   fail_exhausted_reports close jobs that used all their attempts
-- =====================================================================

do $$ begin
  create type public.report_status as enum ('pending', 'processing', 'ready', 'failed');
exception when duplicate_object then null;
end $$;

alter table public.inspection_reports
  add column if not exists status          public.report_status not null default 'pending',
  add column if not exists storage_bucket  text not null default 'results',
  add column if not exists file_size_bytes bigint,
  add column if not exists attempts        integer not null default 0,
  add column if not exists error_code      text,
  add column if not exists error_message   text,
  add column if not exists started_at      timestamptz,
  add column if not exists completed_at    timestamptz,
  add column if not exists updated_at      timestamptz not null default now();

-- One report per inspection (also makes "request" race-safe).
create unique index if not exists inspection_reports_one_per_inspection
  on public.inspection_reports (inspection_id);

drop trigger if exists inspection_reports_set_updated_at on public.inspection_reports;
create trigger inspection_reports_set_updated_at
  before update on public.inspection_reports
  for each row execute function public.set_updated_at();

-- ---------- request ----------
-- Returns {"id", "status", "created"}; created=true means "the caller must enqueue the job".
create or replace function public.request_report(
  p_inspection_id uuid,
  p_organization_id uuid,
  p_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_insp public.inspections%rowtype;
  v_rep  public.inspection_reports%rowtype;
begin
  select * into v_insp
    from public.inspections
   where id = p_inspection_id and organization_id = p_organization_id;
  if not found then
    raise exception 'inspection not found' using errcode = 'P0002';
  end if;
  if v_insp.status <> 'completed' or coalesce(v_insp.quality_passed, false) = false then
    raise exception 'inspection is not ready for a report' using errcode = '55000';
  end if;

  insert into public.inspection_reports (inspection_id, organization_id, generated_by, status)
  values (p_inspection_id, p_organization_id, p_user_id, 'pending')
  on conflict (inspection_id) do nothing
  returning * into v_rep;

  if found then
    return jsonb_build_object('id', v_rep.id, 'status', v_rep.status, 'created', true);
  end if;

  select * into v_rep from public.inspection_reports where inspection_id = p_inspection_id;

  if v_rep.status = 'failed' then  -- the user asks again after a failure: try again
    update public.inspection_reports
       set status = 'pending', attempts = 0, error_code = null, error_message = null,
           generated_by = p_user_id
     where id = v_rep.id and status = 'failed'
    returning * into v_rep;
    return jsonb_build_object('id', v_rep.id, 'status', v_rep.status, 'created', true);
  end if;

  return jsonb_build_object('id', v_rep.id, 'status', v_rep.status, 'created', false);
end;
$$;

-- ---------- claim ----------
create or replace function public.claim_report(
  p_report_id uuid,
  p_max_attempts integer default 3,
  p_stale_minutes integer default 15
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rep public.inspection_reports%rowtype;
begin
  update public.inspection_reports r
     set status = 'processing',
         attempts = r.attempts + 1,
         started_at = now(),
         error_code = null,
         error_message = null
   where r.id = p_report_id
     and r.attempts < p_max_attempts
     and (
          r.status = 'pending'
          or (r.status = 'processing'
              and r.started_at < now() - make_interval(mins => p_stale_minutes))
         )
  returning * into v_rep;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_rep.id,
    'inspection_id', v_rep.inspection_id,
    'organization_id', v_rep.organization_id,
    'generated_by', v_rep.generated_by,
    'attempts', v_rep.attempts
  );
end;
$$;

-- ---------- complete ----------
create or replace function public.complete_report(
  p_report_id uuid,
  p_storage_path text,
  p_size_bytes bigint,
  p_summary jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rep public.inspection_reports%rowtype;
begin
  update public.inspection_reports
     set status = 'ready',
         storage_path = p_storage_path,
         file_size_bytes = p_size_bytes,
         summary = coalesce(p_summary, '{}'::jsonb),
         error_code = null,
         error_message = null,
         completed_at = now()
   where id = p_report_id and status = 'processing'
  returning * into v_rep;

  if not found then
    return false;
  end if;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (v_rep.organization_id, v_rep.generated_by, 'report.generated', 'report', v_rep.id,
          jsonb_build_object('inspection_id', v_rep.inspection_id));
  return true;
end;
$$;

-- ---------- fail ----------
-- p_message must be SAFE to show to the end user.
create or replace function public.fail_report(
  p_report_id uuid,
  p_code text,
  p_message text,
  p_requeue boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.inspection_reports
     set status = case when p_requeue then 'pending'::public.report_status
                       else 'failed'::public.report_status end,
         error_code = left(p_code, 64),
         error_message = left(p_message, 300)
   where id = p_report_id and status = 'processing';
  return found;
end;
$$;

-- ---------- sweeper helpers ----------
create or replace function public.list_stale_reports(
  p_grace_seconds integer default 120,
  p_stale_minutes integer default 15,
  p_max_attempts integer default 3,
  p_limit integer default 100
) returns setof uuid
language sql
security definer
set search_path = ''
as $$
  update public.inspection_reports r
     set updated_at = now()
   where r.id in (
          select s.id
            from public.inspection_reports s
           where s.attempts < p_max_attempts
             and (
                  (s.status = 'pending'
                   and s.updated_at < now() - make_interval(secs => p_grace_seconds))
                  or
                  (s.status = 'processing'
                   and s.started_at < now() - make_interval(mins => p_stale_minutes)
                   and s.updated_at < now() - make_interval(secs => p_grace_seconds))
                 )
           order by s.created_at
           limit p_limit
           for update skip locked
         )
  returning r.id;
$$;

create or replace function public.fail_exhausted_reports(
  p_stale_minutes integer default 15,
  p_max_attempts integer default 3
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.inspection_reports
     set status = 'failed',
         error_code = 'WORKER_CRASHED',
         error_message = 'The report could not be generated. Please try again.'
   where attempts >= p_max_attempts
     and status in ('pending', 'processing')
     and updated_at < now() - make_interval(mins => p_stale_minutes);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------- privileges: service_role ONLY ----------
revoke all on function public.request_report(uuid, uuid, uuid)                 from public, anon, authenticated;
revoke all on function public.claim_report(uuid, integer, integer)             from public, anon, authenticated;
revoke all on function public.complete_report(uuid, text, bigint, jsonb)       from public, anon, authenticated;
revoke all on function public.fail_report(uuid, text, text, boolean)           from public, anon, authenticated;
revoke all on function public.list_stale_reports(integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.fail_exhausted_reports(integer, integer)         from public, anon, authenticated;

grant execute on function public.request_report(uuid, uuid, uuid)                 to service_role;
grant execute on function public.claim_report(uuid, integer, integer)             to service_role;
grant execute on function public.complete_report(uuid, text, bigint, jsonb)       to service_role;
grant execute on function public.fail_report(uuid, text, text, boolean)           to service_role;
grant execute on function public.list_stale_reports(integer, integer, integer, integer) to service_role;
grant execute on function public.fail_exhausted_reports(integer, integer)         to service_role;
