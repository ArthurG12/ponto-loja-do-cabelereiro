-- REP-P/gestão documental: abonos com cancelamento lógico e trilha de auditoria.
begin;

alter table public.justifications
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references auth.users(id),
  add column if not exists void_reason text;

create index if not exists justifications_active_period_idx
  on public.justifications (employee_id, starts_at, ends_at)
  where voided_at is null;

create or replace function public.admin_create_justification(
  p_employee_id uuid,
  p_category text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_notes text
) returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_catalog
as $justification$
declare
  actor uuid := auth.uid();
  created_id uuid;
begin
  if actor is null or not public.is_admin() then
    raise exception 'Acesso de administrador necessário.';
  end if;
  if p_employee_id is null or not exists (
    select 1 from public.employees e where e.id = p_employee_id
  ) then
    raise exception 'Colaboradora não encontrada.';
  end if;
  if p_category is null or length(btrim(p_category)) = 0 or length(p_category) > 80 then
    raise exception 'Informe uma categoria válida para o abono.';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at < p_starts_at then
    raise exception 'Período do abono inválido.';
  end if;
  if length(coalesce(p_notes, '')) > 2000 then
    raise exception 'A observação do abono excede o limite permitido.';
  end if;

  insert into public.justifications (
    employee_id, category, starts_at, ends_at, notes, created_by
  ) values (
    p_employee_id, btrim(p_category), p_starts_at, p_ends_at,
    nullif(btrim(coalesce(p_notes, '')), ''), actor
  ) returning id into created_id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor, 'justification_created', 'justification', created_id::text,
    jsonb_build_object(
      'employee_id', p_employee_id,
      'category', btrim(p_category),
      'starts_at', p_starts_at,
      'ends_at', p_ends_at
    )
  );
  return created_id;
end;
$justification$;

create or replace function public.admin_void_justification(
  p_id uuid,
  p_reason text
) returns boolean
language plpgsql
security definer
set search_path = public, pg_catalog
as $justification$
declare
  actor uuid := auth.uid();
  target public.justifications%rowtype;
begin
  if actor is null or not public.is_admin() then
    raise exception 'Acesso de administrador necessário.';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'Informe um motivo de cancelamento entre 3 e 500 caracteres.';
  end if;

  select * into target
    from public.justifications
   where id = p_id
   for update;
  if not found then
    raise exception 'Abono não encontrado.';
  end if;
  if target.voided_at is not null then
    raise exception 'Este abono já foi cancelado.';
  end if;

  update public.justifications
     set voided_at = clock_timestamp(),
         voided_by = actor,
         void_reason = btrim(p_reason)
   where id = p_id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor, 'justification_voided', 'justification', p_id::text,
    jsonb_build_object(
      'employee_id', target.employee_id,
      'category', target.category,
      'starts_at', target.starts_at,
      'ends_at', target.ends_at,
      'reason', btrim(p_reason)
    )
  );
  return true;
end;
$justification$;

-- Leitura continua disponível via RLS; toda escrita passa pelas RPCs auditadas.
revoke insert, update, delete on table public.justifications
  from anon, authenticated, service_role;
grant select on table public.justifications to authenticated;

revoke all on function public.admin_create_justification(uuid,text,timestamptz,timestamptz,text)
  from public, anon, service_role;
grant execute on function public.admin_create_justification(uuid,text,timestamptz,timestamptz,text)
  to authenticated;

revoke all on function public.admin_void_justification(uuid,text)
  from public, anon, service_role;
grant execute on function public.admin_void_justification(uuid,text)
  to authenticated;

commit;
