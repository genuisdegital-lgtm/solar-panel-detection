-- Organization-scoped catalog values used by Settings and New Inspection pickers.
create table if not exists public.organization_lookup_values (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('site', 'panel_type')),
  value text not null check (char_length(btrim(value)) between 1 and 160),
  created_at timestamptz not null default now(),
  unique (organization_id, kind, value)
);

create index if not exists organization_lookup_values_org_kind_idx
  on public.organization_lookup_values (organization_id, kind, value);

alter table public.organization_lookup_values enable row level security;

create policy "organization_lookup_values_select" on public.organization_lookup_values
  for select to authenticated
  using (public.is_org_member(organization_id));

revoke all on public.organization_lookup_values from anon;
grant select on public.organization_lookup_values to authenticated;
