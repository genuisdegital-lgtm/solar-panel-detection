-- 010_inspection_notifications.sql
-- Emit user-scoped notifications when the worker finishes an inspection.
-- Trigger is idempotent per status transition and never exposes data across orgs.

create or replace function public.notify_inspection_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'completed' then
    if exists (
      select 1 from public.anomalies a
      where a.inspection_id = new.id and a.decision = 'pending'
    ) then
      v_kind := 'review_needed';
    else
      v_kind := 'analysis_complete';
    end if;
  elsif new.status = 'failed' then
    v_kind := 'analysis_failed';
  else
    return new;
  end if;

  insert into public.notifications (user_id, organization_id, kind, inspection_id)
  values (new.created_by, new.organization_id, v_kind, new.id);

  return new;
end;
$$;

drop trigger if exists inspections_notify_status_change on public.inspections;
create trigger inspections_notify_status_change
  after update of status on public.inspections
  for each row execute function public.notify_inspection_status_change();

revoke all on function public.notify_inspection_status_change() from public, anon, authenticated;
