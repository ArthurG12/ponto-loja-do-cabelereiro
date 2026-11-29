-- REP-P — compatibilidade com CNPJ alfanumérico emitido pela Receita Federal desde julho/2026.
-- Mantém os CNPJs numéricos existentes e aplica os dígitos verificadores oficiais módulo 11.
begin;

create or replace function public.rep_is_valid_cnpj(p_cnpj text)
returns boolean
language plpgsql
immutable
strict
set search_path = pg_catalog
as $$
declare
  normalized text := regexp_replace(upper(p_cnpj), '[^A-Z0-9]', '', 'g');
  total integer;
  remainder integer;
  expected_digit integer;
  actual_digit integer;
  character_index integer;
  character_value integer;
  weight integer;
begin
  if normalized !~ '^[A-Z0-9]{12}[0-9]{2}$' then
    return false;
  end if;

  total := 0;
  for character_index in 1..12 loop
    character_value := ascii(substr(normalized, character_index, 1)) - 48;
    weight := ((12 - character_index) % 8) + 2;
    total := total + character_value * weight;
  end loop;
  remainder := total % 11;
  expected_digit := case when remainder < 2 then 0 else 11 - remainder end;
  actual_digit := substr(normalized, 13, 1)::integer;
  if actual_digit <> expected_digit then
    return false;
  end if;

  total := 0;
  for character_index in 1..13 loop
    character_value := ascii(substr(normalized, character_index, 1)) - 48;
    weight := ((13 - character_index) % 8) + 2;
    total := total + character_value * weight;
  end loop;
  remainder := total % 11;
  expected_digit := case when remainder < 2 then 0 else 11 - remainder end;
  actual_digit := substr(normalized, 14, 1)::integer;
  return actual_digit = expected_digit;
end;
$$;

revoke all on function public.rep_is_valid_cnpj(text) from public, anon, authenticated, service_role;

create or replace function public.capture_employer_afd_type2()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  actor uuid := auth.uid();
  actor_cpf text;
  changed boolean := false;
  event_payload jsonb;
  event_time timestamptz := clock_timestamp();
begin
  if tg_op = 'UPDATE' then
    changed := row(
      old.employer_id_type, old.employer_document, old.cno_caepf,
      old.legal_name, old.service_location
    ) is distinct from row(
      new.employer_id_type, new.employer_document, new.cno_caepf,
      new.legal_name, new.service_location
    );
    if not changed then
      return new;
    end if;
  else
    changed := true;
  end if;

  if actor is null or not public.is_admin() then
    raise exception 'Alteração dos dados do empregador exige administrador autenticado.';
  end if;

  select p.cpf into actor_cpf
    from public.profiles p
   where p.id = actor;

  if actor_cpf is null or not public.rep_is_valid_cpf(actor_cpf) then
    raise exception 'Cadastre o CPF válido do responsável antes de alterar os dados do empregador.';
  end if;

  if new.employer_id_type is null or new.employer_id_type not in ('1','2')
     or new.employer_document is null
     or (new.employer_id_type = '1' and not public.rep_is_valid_cnpj(new.employer_document))
     or (new.employer_id_type = '2' and not public.rep_is_valid_cpf(new.employer_document)) then
    raise exception 'Identificação do empregador inválida: informe CNPJ válido (numérico ou alfanumérico) ou CPF válido.';
  end if;

  if new.cno_caepf is not null and new.cno_caepf !~ '^[0-9]{12,14}$' then
    raise exception 'CNO/CAEPF deve conter de 12 a 14 dígitos.';
  end if;

  if new.legal_name is null or length(btrim(new.legal_name)) not between 1 and 150 then
    raise exception 'Razão social/nome do empregador deve conter de 1 a 150 caracteres.';
  end if;

  if new.service_location is null or length(btrim(new.service_location)) not between 1 and 100 then
    raise exception 'Local de prestação de serviços deve conter de 1 a 100 caracteres.';
  end if;

  new.employer_document := case
    when new.employer_id_type = '1' then regexp_replace(upper(new.employer_document), '[^A-Z0-9]', '', 'g')
    else regexp_replace(new.employer_document, '[^0-9]', '', 'g')
  end;

  event_payload := jsonb_build_object(
    'recorded_at', public.rep_afd_format_dh(event_time, new.timezone),
    'responsible_cpf', actor_cpf,
    'employer_id_type', new.employer_id_type,
    'employer_document', new.employer_document,
    'cno_caepf', new.cno_caepf,
    'legal_name', btrim(new.legal_name),
    'service_location', btrim(new.service_location)
  );

  perform public.append_rep_afd_event(
    new.id,
    '2',
    event_payload,
    event_time,
    actor
  );

  return new;
end;
$$;

drop trigger if exists establishments_capture_afd_type2 on public.establishments;
create trigger establishments_capture_afd_type2
after update of employer_id_type, employer_document, cno_caepf, legal_name, service_location
on public.establishments
for each row
execute function public.capture_employer_afd_type2();

revoke all on function public.capture_employer_afd_type2()
  from public, anon, authenticated;

create or replace function public.admin_save_establishment(
  p_establishment_id uuid,
  p_employer_id_type text,
  p_employer_document text,
  p_cno_caepf text,
  p_legal_name text,
  p_service_location text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  saved_id uuid;
  normalized_document text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Acesso de administrador necessário.';
  end if;

  normalized_document := case
    when p_employer_id_type = '1' then regexp_replace(upper(coalesce(p_employer_document, '')), '[^A-Z0-9]', '', 'g')
    else regexp_replace(coalesce(p_employer_document, ''), '[^0-9]', '', 'g')
  end;

  update public.establishments
     set employer_id_type = p_employer_id_type,
         employer_document = normalized_document,
         cno_caepf = nullif(regexp_replace(coalesce(p_cno_caepf, ''), '[^0-9]', '', 'g'), ''),
         legal_name = btrim(coalesce(p_legal_name, '')),
         service_location = btrim(coalesce(p_service_location, '')),
         updated_at = clock_timestamp()
   where id = p_establishment_id
     and active = true
  returning id into saved_id;

  if saved_id is null then
    raise exception 'Estabelecimento ativo não encontrado.';
  end if;

  return saved_id;
end;
$$;

revoke all on function public.admin_save_establishment(uuid,text,text,text,text,text)
  from public, anon;
grant execute on function public.admin_save_establishment(uuid,text,text,text,text,text)
  to authenticated;

commit;
