-- =====================================================================
-- 006_rpc_functions.sql  |  Atomic operations called by the backend
-- Run AFTER 001..005.
--
-- Why functions? PostgREST (supabase-py) cannot run several statements in
-- one transaction. These functions do it server-side, so we never leave an
-- inspection without its image, or an organization without its manager.
--
-- Security:
--   * SECURITY DEFINER + empty search_path (everything is schema-qualified).
--   * EXECUTE is granted to service_role ONLY. React (anon / authenticated)
--     cannot call them, even through /rest/v1/rpc.
--   * They re-check membership and the storage path (defense in depth: the
--     API checks too, but a bug in the API must not be able to cross tenants).
-- =====================================================================

-- ---------- Idempotency keys are PER USER ----------
-- 001 made the key unique per organization: technician B could replay
-- technician A's key and receive A's inspection. Scope it to (org, user, key).
-- (Same index name: create_inspection() below relies on it.)
drop index if exists public.inspections_idempotency_idx;
create unique index inspections_idempotency_idx
  on public.inspections (organization_id, created_by, idempotency_key)
  where idempotency_key is not null;

-- ---------- create_organization ----------
create or replace function public.create_organization(p_name text, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_org  uuid;
begin
  if length(v_name) = 0 or length(v_name) > 120 then
    raise exception 'organization name must be 1 to 120 characters' using errcode = '22023';
  end if;

  insert into public.organizations (name) values (v_name) returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, p_user_id, 'manager');

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id)
  values (v_org, p_user_id, 'organization.created', 'organization', v_org);

  return v_org;
end;
$$;

-- ---------- create_inspection ----------
-- Returns {"id": <uuid>, "created": <bool>}.
-- created = false means "this idempotency key was already used": the existing
-- inspection is returned and NOTHING new is queued.
create or replace function public.create_inspection(
  p_organization_id uuid,
  p_user_id         uuid,
  p_panel_id        uuid,
  p_idempotency_key text,
  p_storage_bucket  text,
  p_storage_path    text,
  p_mime_type       text,
  p_size_bytes      bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id         uuid;
  v_constraint text;
begin
  -- Defense in depth ------------------------------------------------
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id = p_organization_id and m.user_id = p_user_id
  ) then
    raise exception 'user is not a member of this organization' using errcode = '42501';
  end if;

  if p_storage_bucket <> 'originals'
     or split_part(p_storage_path, '/', 1) <> p_organization_id::text
     or split_part(p_storage_path, '/', 2) <> p_user_id::text then
    raise exception 'invalid storage path' using errcode = '22023';
  end if;

  -- Idempotent replay (common case) ---------------------------------
  if p_idempotency_key is not null then
    select i.id into v_id
    from public.inspections i
    where i.organization_id = p_organization_id
      and i.created_by = p_user_id
      and i.idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('id', v_id, 'created', false);
    end if;
  end if;

  -- Create the inspection + its original image + the audit entry ------
  begin
    insert into public.inspections (organization_id, panel_id, created_by, idempotency_key)
    values (p_organization_id, p_panel_id, p_user_id, p_idempotency_key)
    returning id into v_id;

    insert into public.inspection_images
      (inspection_id, organization_id, kind, storage_bucket, storage_path, mime_type, size_bytes)
    values
      (v_id, p_organization_id, 'original', p_storage_bucket, p_storage_path, p_mime_type, p_size_bytes);

    insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
    values (p_organization_id, p_user_id, 'inspection.created', 'inspection', v_id,
            jsonb_build_object('storage_path', p_storage_path));
  exception
    when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      -- Two identical requests raced: the other one won. Return ITS inspection.
      if v_constraint = 'inspections_idempotency_idx' then
        select i.id into v_id
        from public.inspections i
        where i.organization_id = p_organization_id
          and i.created_by = p_user_id
          and i.idempotency_key = p_idempotency_key;
        return jsonb_build_object('id', v_id, 'created', false);
      end if;
      -- Anything else (e.g. the image path is already used): let the API answer 409.
      raise;
  end;

  return jsonb_build_object('id', v_id, 'created', true);
end;
$$;

-- ---------- Lock the functions to the backend ----------
revoke all on function public.create_organization(text, uuid)
  from public, anon, authenticated;
revoke all on function public.create_inspection(uuid, uuid, uuid, text, text, text, text, bigint)
  from public, anon, authenticated;

grant execute on function public.create_organization(text, uuid) to service_role;
grant execute on function public.create_inspection(uuid, uuid, uuid, text, text, text, text, bigint)
  to service_role;
