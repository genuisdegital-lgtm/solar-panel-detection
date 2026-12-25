-- 009_frontend_api_compat.sql
-- Additive compatibility fields for the existing Solar AI frontend.
-- No existing rows are deleted or rewritten; API access remains backend-only.

alter type public.inspection_status add value if not exists 'draft';

alter table public.profiles
  add column if not exists job_title text not null default '',
  add column if not exists default_site text not null default '',
  add column if not exists avatar_bucket text,
  add column if not exists avatar_path text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.solar_panels
  add column if not exists panel_type text not null default '';

alter table public.inspections
  add column if not exists site text not null default '',
  add column if not exists panel_type text not null default '',
  add column if not exists inspected_at date,
  add column if not exists technician_notes text not null default '',
  add column if not exists result_payload jsonb not null default '{}'::jsonb;

alter table public.anomalies
  add column if not exists decision text not null default 'pending',
  add column if not exists manual_class text,
  add column if not exists label text not null default '',
  add column if not exists description text not null default '';

alter table public.inspection_reports
  add column if not exists language text not null default 'en',
  add column if not exists approval_state text not null default 'draft',
  add column if not exists approved_by uuid references auth.users(id),
  add column if not exists approved_at timestamptz;

alter table public.inspection_reports
  add constraint inspection_reports_language_check
    check (language in ('ar', 'en', 'bilingual')),
  add constraint inspection_reports_approval_state_check
    check (approval_state in ('draft', 'issued'));

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{
    "confidence_threshold": 0.5,
    "default_report_language": "en",
    "show_heatmap_by_default": true,
    "interface_language": "en",
    "date_format": "long",
    "time_zone": "UTC",
    "notifications": {
      "analysis_complete": true,
      "review_needed": true,
      "analysis_failed": true,
      "weekly_summary": false
    }
  }'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('analysis_complete', 'review_needed', 'analysis_failed')),
  inspection_id uuid references public.inspections(id) on delete cascade,
  created_at timestamptz not null default now(),
  read boolean not null default false
);

create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);
create index if not exists inspections_org_inspected_idx
  on public.inspections(organization_id, inspected_at desc);

alter table public.user_preferences enable row level security;
alter table public.notifications enable row level security;
-- Intentionally no client policies: only the FastAPI service_role backend accesses these tables.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
