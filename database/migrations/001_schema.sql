-- =====================================================================
-- 001_schema.sql  |  Solar AI Inspection System
-- Tables, enums, indexes, triggers.  Run FIRST.
-- =====================================================================

-- ---------- Enums ----------
create type public.org_role          as enum ('manager', 'technician');
create type public.inspection_status as enum ('queued', 'processing', 'completed', 'failed');
create type public.image_kind        as enum ('original', 'processed', 'thumbnail', 'anomaly_map');
create type public.model_kind        as enum ('detector', 'anomaly');

-- ---------- Helper: updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- profiles ----------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  created_at timestamptz not null default now()
);

-- Auto-create a profile when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- organizations ----------
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- ---------- organization_members ----------
create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            public.org_role not null default 'technician',
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- ---------- solar_panels ----------
create table public.solar_panels (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null,
  location_label  text,
  notes           text,
  created_at      timestamptz not null default now(),
  unique (id, organization_id)           -- needed for composite FK from inspections
);
create index solar_panels_org_idx on public.solar_panels (organization_id);

-- ---------- ai_models (registry of model versions) ----------
create table public.ai_models (
  id          uuid primary key default gen_random_uuid(),
  kind        public.model_kind not null,
  name        text not null,              -- e.g. yolov8s
  version     text not null,              -- e.g. v1
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (kind, name, version)
);

-- ---------- inspections ----------
create table public.inspections (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  panel_id          uuid,
  created_by        uuid not null references auth.users (id),
  status            public.inspection_status not null default 'queued',

  -- quality gate (from AI contract)
  quality_passed    boolean,
  quality_warnings  text[] not null default '{}',
  blur_score        numeric,

  -- anomaly summary
  anomaly_score     numeric,

  -- which models produced the result
  detector_model_id uuid references public.ai_models (id),
  anomaly_model_id  uuid references public.ai_models (id),
  detector_version  text,
  anomaly_version   text,

  -- failure info
  error_code        text,
  error_message     text,
  attempts          integer not null default 0,

  -- lets the API ignore a duplicated POST
  idempotency_key   text,

  started_at        timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  unique (id, organization_id),          -- needed for composite FKs from child tables
  foreign key (panel_id, organization_id)
    references public.solar_panels (id, organization_id),
  constraint completed_has_timestamp
    check (status <> 'completed' or completed_at is not null)
);
create index inspections_org_created_idx on public.inspections (organization_id, created_at desc);
create index inspections_created_by_idx  on public.inspections (created_by);
create index inspections_active_status_idx
  on public.inspections (status) where status in ('queued', 'processing');
create unique index inspections_idempotency_idx
  on public.inspections (organization_id, idempotency_key)
  where idempotency_key is not null;

create trigger inspections_set_updated_at
  before update on public.inspections
  for each row execute function public.set_updated_at();

-- ---------- inspection_images ----------
create table public.inspection_images (
  id              uuid primary key default gen_random_uuid(),
  inspection_id   uuid not null,
  organization_id uuid not null,
  kind            public.image_kind not null,
  storage_bucket  text not null,
  storage_path    text not null,
  mime_type       text,
  size_bytes      bigint,
  width           integer,
  height          integer,
  created_at      timestamptz not null default now(),
  foreign key (inspection_id, organization_id)
    references public.inspections (id, organization_id) on delete cascade,
  unique (storage_bucket, storage_path)
);
create index inspection_images_inspection_idx on public.inspection_images (inspection_id);

-- ---------- detections (YOLO) ----------
-- (inspection_id, detection_index) is unique -> saving results is idempotent:
-- the worker can upsert the same list again after a retry without duplicates.
create table public.detections (
  id              uuid primary key default gen_random_uuid(),
  inspection_id   uuid not null,
  organization_id uuid not null,
  detection_index integer not null,
  class_id        smallint not null check (class_id >= 0),
  class_name      text not null,
  confidence      numeric not null check (confidence between 0 and 1),
  x1 integer not null check (x1 >= 0),
  y1 integer not null check (y1 >= 0),
  x2 integer not null,
  y2 integer not null,
  created_at      timestamptz not null default now(),
  foreign key (inspection_id, organization_id)
    references public.inspections (id, organization_id) on delete cascade,
  unique (inspection_id, detection_index),
  check (x2 > x1 and y2 > y1)
);
create index detections_inspection_idx on public.detections (inspection_id);

-- ---------- anomalies (suspicious regions, NOT classified defects) ----------
create table public.anomalies (
  id              uuid primary key default gen_random_uuid(),
  inspection_id   uuid not null,
  organization_id uuid not null,
  region_index    integer not null,
  score           numeric not null,
  x1 integer not null check (x1 >= 0),
  y1 integer not null check (y1 >= 0),
  x2 integer not null,
  y2 integer not null,
  created_at      timestamptz not null default now(),
  foreign key (inspection_id, organization_id)
    references public.inspections (id, organization_id) on delete cascade,
  unique (inspection_id, region_index),
  check (x2 > x1 and y2 > y1)
);
create index anomalies_inspection_idx on public.anomalies (inspection_id);

-- ---------- inspection_reports ----------
create table public.inspection_reports (
  id              uuid primary key default gen_random_uuid(),
  inspection_id   uuid not null,
  organization_id uuid not null,
  generated_by    uuid references auth.users (id),
  storage_path    text,
  summary         jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  foreign key (inspection_id, organization_id)
    references public.inspections (id, organization_id) on delete cascade
);
create index inspection_reports_inspection_idx on public.inspection_reports (inspection_id);

-- ---------- audit_logs ----------
create table public.audit_logs (
  id              bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete set null,
  user_id         uuid,
  action          text not null,          -- e.g. inspection.created, report.generated
  entity_type     text,
  entity_id       uuid,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);

-- ---------- Seed: model registry (matches ai_contract.md) ----------
insert into public.ai_models (kind, name, version, description) values
  ('detector', 'yolov8', 'v1', 'YOLOv8 baseline, 20 epochs'),
  ('anomaly',  'efficientad', 'v1', 'EfficientAD baseline (to be compared with PatchCore)')
on conflict do nothing;
