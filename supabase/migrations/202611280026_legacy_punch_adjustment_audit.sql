-- Correções administrativas restritas ao histórico legado, com trilha antes/depois.
begin;

create or replace function public.admin_adjust_punch(
  p_action text,
  p_punch_id uuid,
  p_employee_id uuid,
  p_type public.punch_kind,
  p_recorded_at timestamptz,
  p_reason text
) returns public.punches
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  actor uuid := auth.uid();
  target public.punches%rowtype;
  result public.punches%rowtype;
  day date;
  sched text;
begin
  if actor is null or not public.is_admin() then
    raise exception 'Acesso de administrador necessário.';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'Informe um motivo entre 3 e 500 caracteres.';
  end if;
  if p_action is null or p_action not in ('void', 'retime', 'insert') then
    raise exception 'Ajuste inválido.';
  end if;

  if p_action in ('void', 'retime') then
    select * into target
      from public.punches
     where id = p_punch_id and voided_at is null
     for update;
    if not found then
      raise exception 'Marcação legada não encontrada.';
    end if;
    if target.source not in ('tablet', 'ajuste') then
      raise exception 'Somente marcações legadas podem ser corrigidas.';
    end if;
  end if;

  if p_action = 'void' then
    update public.punches
       set voided_at = clock_timestamp(), void_reason = btrim(p_reason)
     where id = target.id
     returning * into result;

    insert into public.punch_corrections (
      employee_id, original_punch_id, requested_type, reason, status,
      reviewed_by, reviewed_at, review_note
    ) values (
      target.employee_id, target.id, target.punch_type, btrim(p_reason), 'approved',
      actor, clock_timestamp(), 'Anulada pelo administrador'
    );
    insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
    values (actor, 'punch_voided', 'punch', target.id::text,
      jsonb_build_object('reason', btrim(p_reason), 'old_type', target.punch_type,
        'old_recorded_at', target.recorded_at, 'source', target.source));
    return result;
  end if;

  if p_recorded_at is null or not isfinite(p_recorded_at) then
    raise exception 'Informe um horário válido.';
  end if;
  day := (p_recorded_at at time zone 'America/Sao_Paulo')::date;

  if p_action = 'retime' then
    if (target.recorded_at at time zone 'America/Sao_Paulo')::date <> day then
      raise exception 'A correção precisa permanecer no mesmo dia.';
    end if;
    select schedule_code into sched from public.employees where id = target.employee_id;
    if sched is null then raise exception 'Colaboradora não encontrada.'; end if;
    perform public.assert_punch_order(target.employee_id, sched, day, target.id, target.punch_type, p_recorded_at);
    update public.punches set recorded_at = p_recorded_at
     where id = target.id returning * into result;
    insert into public.punch_corrections (
      employee_id, original_punch_id, requested_at, requested_type, reason, status,
      reviewed_by, reviewed_at, review_note
    ) values (result.employee_id, result.id, p_recorded_at, result.punch_type,
      btrim(p_reason), 'approved', actor, clock_timestamp(), 'Horário corrigido');
    insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
    values (actor, 'punch_retimed', 'punch', result.id::text,
      jsonb_build_object('reason', btrim(p_reason), 'old_recorded_at', target.recorded_at,
        'new_recorded_at', result.recorded_at, 'type', result.punch_type, 'source', target.source));
    return result;
  end if;

  if p_employee_id is null or p_type is null then
    raise exception 'Informe a colaboradora e o tipo da marcação.';
  end if;
  select schedule_code into sched from public.employees where id = p_employee_id;
  if sched is null then raise exception 'Colaboradora não encontrada.'; end if;
  perform public.assert_punch_order(p_employee_id, sched, day, null, p_type, p_recorded_at);
  insert into public.punches (employee_id, punch_type, recorded_at, source, client_request_id)
  values (p_employee_id, p_type, p_recorded_at, 'ajuste', gen_random_uuid())
  returning * into result;
  insert into public.punch_corrections (
    employee_id, original_punch_id, requested_at, requested_type, reason, status,
    reviewed_by, reviewed_at, review_note
  ) values (p_employee_id, result.id, p_recorded_at, p_type, btrim(p_reason),
    'approved', actor, clock_timestamp(), 'Marcação incluída');
  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (actor, 'punch_inserted', 'punch', result.id::text,
    jsonb_build_object('reason', btrim(p_reason), 'recorded_at', result.recorded_at,
      'type', result.punch_type, 'source', result.source));
  return result;
end;
$function$;

revoke all on function public.admin_adjust_punch(text,uuid,uuid,public.punch_kind,timestamptz,text)
  from public, anon, service_role;
grant execute on function public.admin_adjust_punch(text,uuid,uuid,public.punch_kind,timestamptz,text)
  to authenticated;

commit;
