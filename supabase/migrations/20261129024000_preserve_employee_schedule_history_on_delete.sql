-- Schedule history is an append-only archive and must survive employee removal.
-- Keep the UUID as the historical subject key without a cascading/restricting FK.

begin;

alter table public.employee_schedule_history
  drop constraint if exists employee_schedule_history_employee_id_fkey;

commit;
