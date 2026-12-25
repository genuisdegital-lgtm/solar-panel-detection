-- =====================================================================
-- 004_rls_test.sql  |  Isolation + permission test (single result table)
--
-- Needs at least 2 users in Authentication > Users (picked automatically).
-- Run the whole script. The LAST statement returns ONE table with PASS/FAIL
-- per test. Everything is rolled back at the end (no data left behind).
-- =====================================================================

begin;

-- ---------- Pick two users ----------
select set_config('test.user_a',
  (select id::text from auth.users order by created_at limit 1), true);
select set_config('test.user_b',
  (select id::text from auth.users order by created_at limit 1 offset 1), true);

do $$
begin
  if nullif(current_setting('test.user_a', true), '') is null
     or nullif(current_setting('test.user_b', true), '') is null then
    raise exception 'You need at least 2 users in Authentication > Users before running this test.';
  end if;
end $$;

-- ---------- Setup (as postgres, bypasses RLS) ----------
insert into public.organizations (id, name) values
  ('a0000000-0000-0000-0000-00000000000a', 'Company A'),
  ('b0000000-0000-0000-0000-00000000000b', 'Company B');

insert into public.organization_members (organization_id, user_id, role) values
  ('a0000000-0000-0000-0000-00000000000a', current_setting('test.user_a')::uuid, 'manager'),
  ('b0000000-0000-0000-0000-00000000000b', current_setting('test.user_b')::uuid, 'manager');

insert into public.inspections (id, organization_id, created_by) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', current_setting('test.user_a')::uuid),
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', current_setting('test.user_b')::uuid);

insert into public.detections
  (inspection_id, organization_id, detection_index, class_id, class_name, confidence, x1, y1, x2, y2)
values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 0, 1, 'bird_droppings', 0.87, 10, 10, 50, 50),
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 0, 4, 'cracks',         0.91, 20, 20, 90, 60);

-- ======================= USER A =======================
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.user_a'), 'role', 'authenticated')::text, true);

-- read tests (results are stashed in settings, shown in the final table)
select set_config('test.a_orgs',  (select count(*) from public.organizations)::text, true);
select set_config('test.a_insp',  (select count(*) from public.inspections)::text, true);
select set_config('test.a_cross', (select count(*) from public.inspections
                                    where id = 'b1000000-0000-0000-0000-000000000001')::text, true);
select set_config('test.a_det',   (select string_agg(class_name, ',') from public.detections), true);

-- write tests
do $$
declare r text;
begin
  -- A creates a panel in its OWN org -> should be allowed
  begin
    insert into public.solar_panels (organization_id, name)
    values ('a0000000-0000-0000-0000-00000000000a', 'own panel');
    r := 'ALLOWED';
  exception when others then r := 'BLOCKED';
  end;
  perform set_config('test.w_own_panel', r, true);

  -- A creates a panel in Company B -> must be blocked
  begin
    insert into public.solar_panels (organization_id, name)
    values ('b0000000-0000-0000-0000-00000000000b', 'hack');
    r := 'ALLOWED';
  exception when others then r := 'BLOCKED';
  end;
  perform set_config('test.w_other_panel', r, true);

  -- A edits results -> must be blocked
  begin
    update public.detections set class_name = 'cracks';
    r := 'ALLOWED';
  exception when others then r := 'BLOCKED';
  end;
  perform set_config('test.w_update_det', r, true);

  -- A creates an inspection directly -> must be blocked (only the API creates them)
  begin
    insert into public.inspections (organization_id, created_by)
    values ('a0000000-0000-0000-0000-00000000000a', current_setting('test.user_a')::uuid);
    r := 'ALLOWED';
  exception when others then r := 'BLOCKED';
  end;
  perform set_config('test.w_insert_insp', r, true);
end $$;

reset role;

-- ======================= USER B =======================
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.user_b'), 'role', 'authenticated')::text, true);

select set_config('test.b_orgs',  (select count(*) from public.organizations)::text, true);
select set_config('test.b_insp',  (select count(*) from public.inspections)::text, true);
select set_config('test.b_cross', (select count(*) from public.inspections
                                    where id = 'a1000000-0000-0000-0000-000000000001')::text, true);
select set_config('test.b_det',   (select string_agg(class_name, ',') from public.detections), true);

reset role;

-- ======================= ANON (not logged in) =======================
set local role anon;
do $$
declare r text;
begin
  begin
    perform count(*) from public.inspections;
    r := 'ALLOWED';
  exception when others then r := 'BLOCKED';
  end;
  perform set_config('test.anon_read', r, true);
end $$;
reset role;

-- ======================= FINAL RESULT (one table) =======================
select
  test,
  expected,
  actual,
  case when expected = actual then 'PASS' else 'FAIL' end as status
from (values
  ('A sees only its organization (count)',         '1',              current_setting('test.a_orgs')),
  ('A sees only its inspections (count)',          '1',              current_setting('test.a_insp')),
  ('A cannot read B inspection by id (count)',     '0',              current_setting('test.a_cross')),
  ('A sees only its detections',                   'bird_droppings', current_setting('test.a_det')),
  ('B sees only its organization (count)',         '1',              current_setting('test.b_orgs')),
  ('B sees only its inspections (count)',          '1',              current_setting('test.b_insp')),
  ('B cannot read A inspection by id (count)',     '0',              current_setting('test.b_cross')),
  ('B sees only its detections',                   'cracks',         current_setting('test.b_det')),
  ('A can create a panel in its own org',          'ALLOWED',        current_setting('test.w_own_panel')),
  ('A cannot create a panel in Company B',         'BLOCKED',        current_setting('test.w_other_panel')),
  ('A cannot edit detections (results)',           'BLOCKED',        current_setting('test.w_update_det')),
  ('A cannot create inspections directly',         'BLOCKED',        current_setting('test.w_insert_insp')),
  ('Anonymous user cannot read inspections',       'BLOCKED',        current_setting('test.anon_read'))
) as t(test, expected, actual);

rollback;
