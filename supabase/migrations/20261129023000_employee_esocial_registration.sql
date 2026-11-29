-- Capture the optional eSocial employment registration for AEJ linkage.
-- The AEJ layout defines matEsocial as 1–30 alphanumeric characters.

begin;

alter table public.employees
  add column if not exists esocial_registration text;

alter table public.employees
  drop constraint if exists employees_esocial_registration_check;

alter table public.employees
  add constraint employees_esocial_registration_check
  check (
    esocial_registration is null
    or (
      length(btrim(esocial_registration)) between 1 and 30
      and esocial_registration !~ '[|[:cntrl:]]'
    )
  );

create or replace function public.admin_save_employee(
  p_id uuid,
  p_name text,
  p_schedule text,
  p_pin text,
  p_active boolean,
  p_cpf text,
  p_esocial_registration text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_catalog
as $function$
declare
  actor uuid := auth.uid();
  saved_id uuid;
  normalized_registration text := nullif(btrim(p_esocial_registration), '');
begin
  if actor is null or not public.is_admin() then
    raise exception 'Acesso de administrador necessário.';
  end if;

  if normalized_registration is not null
    and (
      length(normalized_registration) > 30
      or normalized_registration ~ '[|[:cntrl:]]'
    )
  then
    raise exception 'A matrícula eSocial deve ter até 30 caracteres e não conter delimitadores ou controles.';
  end if;

  saved_id := public.admin_save_employee(
    p_id, p_name, p_schedule, p_pin, p_active, p_cpf
  );

  update public.employees
     set esocial_registration = normalized_registration,
         updated_at = clock_timestamp()
   where id = saved_id;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    actor,
    'employee_esocial_registration_saved',
    'employee',
    saved_id::text,
    jsonb_build_object('registration_present', normalized_registration is not null)
  );

  return saved_id;
end;
$function$;

revoke all on function public.admin_save_employee(uuid, text, text, text, boolean, text)
  from public, anon, authenticated;
revoke all on function public.admin_save_employee(uuid, text, text, text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_save_employee(uuid, text, text, text, boolean, text, text)
  to authenticated;

commit;
