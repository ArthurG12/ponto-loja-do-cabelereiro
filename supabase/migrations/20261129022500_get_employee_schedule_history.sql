-- Backend-only range query for versioned contractual schedules.
-- Returns the latest schedule before the requested period plus changes within it.

begin;

create or replace function public.get_employee_schedule_history(
  p_employee_ids uuid[],
  p_start timestamptz,
  p_end timestamptz
)
returns table (
  employee_id uuid,
  schedule_code text,
  valid_from timestamptz,
  recorded_at timestamptz,
  source text,
  actor_id uuid
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_employee_ids is null
    or cardinality(p_employee_ids) < 1
    or cardinality(p_employee_ids) > 500
    or array_position(p_employee_ids, null) is not null
    or p_start is null
    or p_end is null
    or p_start >= p_end
    or p_end - p_start > interval '93 days'
  then
    raise exception 'Parâmetros de histórico de jornada inválidos.';
  end if;

  return query
  with requested as (
    select distinct unnest(p_employee_ids) as id
  ),
  previous_schedule as (
    select distinct on (h.employee_id)
      h.employee_id, h.schedule_code, h.valid_from, h.recorded_at, h.source, h.actor_id
    from public.employee_schedule_history h
    join requested r on r.id = h.employee_id
    where h.valid_from < p_start
    order by h.employee_id, h.valid_from desc
  ),
  period_changes as (
    select h.employee_id, h.schedule_code, h.valid_from, h.recorded_at, h.source, h.actor_id
    from public.employee_schedule_history h
    join requested r on r.id = h.employee_id
    where h.valid_from >= p_start and h.valid_from < p_end
  )
  select * from previous_schedule
  union all
  select * from period_changes
  order by employee_id, valid_from;
end;
$$;

revoke all on function public.get_employee_schedule_history(uuid[], timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.get_employee_schedule_history(uuid[], timestamptz, timestamptz)
  to service_role;

commit;
