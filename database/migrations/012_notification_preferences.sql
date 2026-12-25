-- 012_notification_preferences.sql
-- Respect each user's notification switches when an inspection changes status.
-- The in-app notification is written only for the inspection owner.
create or replace function public.notify_inspection_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_enabled boolean;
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

  select coalesce((p.preferences #>> array['notifications', v_kind])::boolean, true)
    into v_enabled
    from public.user_preferences p
    where p.user_id = new.created_by;

  if coalesce(v_enabled, true) then
    insert into public.notifications (user_id, organization_id, kind, inspection_id)
    values (new.created_by, new.organization_id, v_kind, new.id);
  end if;

  return new;
end;
$$;

revoke all on function public.notify_inspection_status_change() from public, anon, authenticated;
