-- Performance hardening: initplan-safe RLS expressions and FK covering indexes.
-- Authorization predicates are unchanged; stable auth lookups are evaluated once per statement.
begin;

drop policy if exists "profiles self or admin" on public.profiles;
create policy "profiles self or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "employees admin or own profile" on public.employees;
create policy "employees admin or own profile" on public.employees
  for select to authenticated
  using ((select public.is_admin()) or auth_user_id = (select auth.uid()));

drop policy if exists "punches admin or own" on public.punches;
create policy "punches admin or own" on public.punches
  for select to authenticated
  using (
    (select public.is_admin())
    or employee_id in (
      select e.id from public.employees e where e.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists "corrections self or admin read" on public.punch_corrections;
create policy "corrections self or admin read" on public.punch_corrections
  for select to authenticated
  using (
    (select public.is_admin())
    or employee_id in (
      select e.id from public.employees e where e.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists "corrections self insert" on public.punch_corrections;
create policy "corrections self insert" on public.punch_corrections
  for insert to authenticated
  with check (
    employee_id in (
      select e.id from public.employees e where e.auth_user_id = (select auth.uid())
    )
    or (select public.is_admin())
  );

drop policy if exists "time marks admin or own read" on public.time_marks;
create policy "time marks admin or own read" on public.time_marks
  for select to authenticated
  using (
    (select public.is_admin())
    or employee_id in (
      select e.id from public.employees e where e.auth_user_id = (select auth.uid())
    )
  );

create index if not exists audit_log_actor_id_idx
  on public.audit_log (actor_id);
create index if not exists justifications_created_by_idx
  on public.justifications (created_by);
create index if not exists justifications_employee_id_idx
  on public.justifications (employee_id);
create index if not exists punch_corrections_employee_id_idx
  on public.punch_corrections (employee_id);
create index if not exists punch_corrections_original_punch_id_idx
  on public.punch_corrections (original_punch_id);
create index if not exists punch_corrections_reviewed_by_idx
  on public.punch_corrections (reviewed_by);
create index if not exists rep_events_actor_id_idx
  on public.rep_events (actor_id);
create index if not exists rep_events_related_mark_id_idx
  on public.rep_events (related_mark_id);

commit;
