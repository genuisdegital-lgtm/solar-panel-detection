-- =====================================================================
-- 007_worker_functions.sql  |  Atomic SQL functions used by the AI worker (phase 4)
-- Run AFTER 001..006. Safe to re-run.
--
-- Why SQL functions: PostgREST cannot run several statements in ONE
-- transaction. The worker needs "save detections + anomalies + update the
-- inspection" to be all-or-nothing, and "take this job" to be race-free
-- (the same job can be delivered twice by the broker).
--
--   claim_inspection    queued -> processing (or a stale 'processing' one)
--   complete_inspection save result + status completed (replaces older rows)
--   fail_inspection     status failed, or back to queued for a retry
--   list_stale_inspections  jobs the sweeper must re-send to the broker
--
-- All four: SECURITY DEFINER, empty search_path, callable ONLY by service_role.
-- =====================================================================

-- ---------- claim ----------
-- Returns null if the job must NOT be processed (already completed/failed,
-- being processed by a live worker, or too many attempts).
create or replace function public.claim_inspection(
  p_inspection_id uuid,
  p_max_attempts  integer default 3,
  p_stale_minutes integer default 15
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.inspections%rowtype;
  v_img public.inspection_images%rowtype;
begin
  update public.inspections i
     set status     = 'processing',
         attempts   = i.attempts + 1,
         started_at = now(),
         updated_at = now(),
         error_code = null,
         error_message = null
   where i.id = p_inspection_id
     and i.attempts < p_max_attempts
     and (
          i.status = 'queued'
          or (i.status = 'processing'
              and i.started_at < now() - make_interval(mins => p_stale_minutes))
         )
  returning * into v_row;

  if not found then
    return null;
  end if;

  select * into v_img
    from public.inspection_images
   where inspection_id = v_row.id and kind = 'original'
   order by created_at
   limit 1;

  return jsonb_build_object(
    'id',              v_row.id,
    'organization_id', v_row.organization_id,
    'attempts',        v_row.attempts,
    'image_id',        v_img.id,
    'storage_bucket',  v_img.storage_bucket,
    'storage_path',    v_img.storage_path
  );
end;
$$;

-- ---------- complete ----------
-- p_result (already validated by the worker):
--   { "detector_version": "yolov8s-v1", "anomaly_version": null,
--     "width": 4000, "height": 3000,
--     "quality": {"passed": true, "blur_score": 152.3, "warnings": []},
--     "detections": [{"class_id":1,"class_name":"x","confidence":0.8,"bbox":[1,2,3,4]}],
--     "anomaly": {"score": null, "regions": [{"bbox":[..],"score":0.7}]} }
-- Returns true if saved, false if the inspection was no longer 'processing'.
create or replace function public.complete_inspection(
  p_inspection_id uuid,
  p_result        jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org          uuid;
  v_det_version  text := nullif(p_result ->> 'detector_version', '');
  v_ano_version  text := nullif(p_result ->> 'anomaly_version', '');
  v_det_model    uuid;
  v_ano_model    uuid;
  v_quality_ok   boolean := (p_result #>> '{quality,passed}')::boolean;
  v_warnings     text[];
begin
  -- Lock the row: only a 'processing' inspection can be completed.
  select organization_id into v_org
    from public.inspections
   where id = p_inspection_id and status = 'processing'
   for update;
  if not found then
    return false;
  end if;

  -- Versions look like "yolov8s-v1": name = everything before the last '-',
  -- version = after it. Unknown versions are kept as text only (model id null).
  if v_det_version is not null and position('-' in v_det_version) > 0 then
    select id into v_det_model from public.ai_models
     where kind = 'detector'
       and name    = regexp_replace(v_det_version, '-[^-]*$', '')
       and version = regexp_replace(v_det_version, '^.*-', '');
  end if;
  if v_ano_version is not null and position('-' in v_ano_version) > 0 then
    select id into v_ano_model from public.ai_models
     where kind = 'anomaly'
       and name    = regexp_replace(v_ano_version, '-[^-]*$', '')
       and version = regexp_replace(v_ano_version, '^.*-', '');
  end if;

  select coalesce(array_agg(w), '{}') into v_warnings
    from jsonb_array_elements_text(coalesce(p_result #> '{quality,warnings}', '[]'::jsonb)) w;

  -- Replace any rows left by a previous attempt (retry-safe).
  delete from public.detections where inspection_id = p_inspection_id;
  delete from public.anomalies  where inspection_id = p_inspection_id;

  -- A failed quality gate means no detections (contract section 4).
  if coalesce(v_quality_ok, false) then
    insert into public.detections
      (inspection_id, organization_id, detection_index,
       class_id, class_name, confidence, x1, y1, x2, y2)
    select p_inspection_id, v_org, (d.ord - 1)::integer,
           (d.j ->> 'class_id')::smallint,
           d.j ->> 'class_name',
           (d.j ->> 'confidence')::numeric,
           (d.j #>> '{bbox,0}')::integer, (d.j #>> '{bbox,1}')::integer,
           (d.j #>> '{bbox,2}')::integer, (d.j #>> '{bbox,3}')::integer
      from jsonb_array_elements(coalesce(p_result -> 'detections', '[]'::jsonb))
           with ordinality as d(j, ord);

    insert into public.anomalies
      (inspection_id, organization_id, region_index, score, x1, y1, x2, y2)
    select p_inspection_id, v_org, (r.ord - 1)::integer,
           (r.j ->> 'score')::numeric,
           (r.j #>> '{bbox,0}')::integer, (r.j #>> '{bbox,1}')::integer,
           (r.j #>> '{bbox,2}')::integer, (r.j #>> '{bbox,3}')::integer
      from jsonb_array_elements(coalesce(p_result #> '{anomaly,regions}', '[]'::jsonb))
           with ordinality as r(j, ord);
  end if;

  update public.inspection_images
     set width  = (p_result ->> 'width')::integer,
         height = (p_result ->> 'height')::integer
   where inspection_id = p_inspection_id and kind = 'original';

  update public.inspections
     set status            = 'completed',
         quality_passed    = v_quality_ok,
         quality_warnings  = v_warnings,
         blur_score        = (p_result #>> '{quality,blur_score}')::numeric,
         anomaly_score     = (p_result #>> '{anomaly,score}')::numeric,
         detector_model_id = v_det_model,
         anomaly_model_id  = v_ano_model,
         detector_version  = v_det_version,
         anomaly_version   = v_ano_version,
         error_code        = null,
         error_message     = null,
         completed_at      = now(),
         updated_at        = now()
   where id = p_inspection_id;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (v_org, null, 'inspection.completed', 'inspection', p_inspection_id,
          jsonb_build_object('quality_passed', v_quality_ok, 'detector_version', v_det_version));

  return true;
end;
$$;

-- ---------- fail ----------
-- p_requeue = true  -> back to 'queued' (the worker retries later)
-- p_requeue = false -> final 'failed'
-- p_message must be SAFE to show to the end user (no paths, keys, stack traces).
create or replace function public.fail_inspection(
  p_inspection_id uuid,
  p_code          text,
  p_message       text,
  p_requeue       boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  update public.inspections
     set status        = case when p_requeue then 'queued'::public.inspection_status
                              else 'failed'::public.inspection_status end,
         error_code    = left(p_code, 64),
         error_message = left(p_message, 300),
         completed_at  = case when p_requeue then null else now() end,
         updated_at    = now()
   where id = p_inspection_id and status = 'processing'
  returning organization_id into v_org;

  if not found then
    return false;
  end if;

  if not p_requeue then
    insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
    values (v_org, null, 'inspection.failed', 'inspection', p_inspection_id,
            jsonb_build_object('error_code', left(p_code, 64)));
  end if;
  return true;
end;
$$;

-- ---------- stale jobs (for the sweeper) ----------
-- Jobs that the broker may have lost: 'queued' for a while (Redis was down when
-- the API tried to enqueue), or 'processing' for too long (worker crashed).
-- Returns their ids AND bumps updated_at, so the same job is re-sent at most once
-- per grace period (a slow backlog must not be flooded with duplicates).
create or replace function public.list_stale_inspections(
  p_queued_grace_seconds integer default 120,
  p_stale_minutes        integer default 15,
  p_max_attempts         integer default 3,
  p_limit                integer default 100
) returns setof uuid
language sql
security definer
set search_path = ''
as $$
  update public.inspections i
     set updated_at = now()
   where i.id in (
          select s.id
            from public.inspections s
           where s.attempts < p_max_attempts
             and (
                  (s.status = 'queued'
                   and s.updated_at < now() - make_interval(secs => p_queued_grace_seconds))
                  or
                  (s.status = 'processing'
                   and s.started_at < now() - make_interval(mins => p_stale_minutes)
                   and s.updated_at < now() - make_interval(secs => p_queued_grace_seconds))
                 )
           order by s.created_at
           limit p_limit
           for update skip locked
         )
  returning i.id;
$$;

-- A job that used up all its attempts while 'processing' (worker crashed every
-- time) would stay 'processing' forever: close it.
create or replace function public.fail_exhausted_inspections(
  p_stale_minutes integer default 15,
  p_max_attempts  integer default 3
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.inspections
     set status = 'failed',
         error_code = 'WORKER_CRASHED',
         error_message = 'The analysis could not be completed. Please try again.',
         completed_at = now(),
         updated_at = now()
   where attempts >= p_max_attempts
     and status in ('queued', 'processing')
     and updated_at < now() - make_interval(mins => p_stale_minutes);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------- privileges: service_role ONLY ----------
revoke all on function public.claim_inspection(uuid, integer, integer)                from public, anon, authenticated;
revoke all on function public.complete_inspection(uuid, jsonb)                        from public, anon, authenticated;
revoke all on function public.fail_inspection(uuid, text, text, boolean)              from public, anon, authenticated;
revoke all on function public.list_stale_inspections(integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.fail_exhausted_inspections(integer, integer)            from public, anon, authenticated;

grant execute on function public.claim_inspection(uuid, integer, integer)                to service_role;
grant execute on function public.complete_inspection(uuid, jsonb)                        to service_role;
grant execute on function public.fail_inspection(uuid, text, text, boolean)              to service_role;
grant execute on function public.list_stale_inspections(integer, integer, integer, integer) to service_role;
grant execute on function public.fail_exhausted_inspections(integer, integer)            to service_role;
