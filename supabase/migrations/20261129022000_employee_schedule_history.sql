-- Preserve every contractual schedule version without rewriting original punches.
-- Only the trusted backend may read the history; inserts are trigger-owned.

begin;

create table if not exists public.employee_schedule_history (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  schedule_code text not null check (schedule_code in ('A', 'B')),
  valid_from timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  source text not null check (source in ('employee_created', 'schedule_change')),
  actor_id uuid,
  constraint employee_schedule_history_employee_valid_from_key unique (employee_id, valid_from)
);

create index if not exists employee_schedule_history_lookup_idx
  on public.employee_schedule_history (employee_id, valid_from desc);

alter table public.employee_schedule_history enable row level security;

revoke all on table public.employee_schedule_history from anon, authenticated, service_role;
grant select on table public.employee_schedule_history to service_role;

create or replace function public.capture_employee_schedule_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_time timestamptz := clock_timestamp();
begin
  if tg_op = 'INSERT' then
    insert into public.employee_schedule_history
      (employee_id, schedule_code, valid_from, source, actor_id)
    values
      (new.id, new.schedule_code, event_time, 'employee_created', auth.uid());
    return new;
  end if;

  if new.schedule_code is distinct from old.schedule_code then
    insert into public.employee_schedule_history
      (employee_id, schedule_code, valid_from, source, actor_id)
    values
      (new.id, new.schedule_code, event_time, 'schedule_change', auth.uid());
  end if;
  return new;
end;
$$;

revoke all on function public.capture_employee_schedule_history() from public, anon, authenticated, service_role;

drop trigger if exists employees_schedule_history_insert on public.employees;
create trigger employees_schedule_history_insert
after insert on public.employees
for each row execute function public.capture_employee_schedule_history();

drop trigger if exists employees_schedule_history_update on public.employees;
create trigger employees_schedule_history_update
after update of schedule_code on public.employees
for each row when (old.schedule_code is distinct from new.schedule_code)
execute function public.capture_employee_schedule_history();

commit;
