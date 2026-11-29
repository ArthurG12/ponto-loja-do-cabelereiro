-- REP-P — leitura administrativa exclusivamente pelo backend autenticado.
-- O navegador não recebe SELECT direto em punches/time_marks; o backend valida Auth
-- e role=admin antes de consultar usando service_role.
begin;

grant select on table public.punches, public.time_marks, public.justifications
  to service_role;

revoke insert, update, delete on table public.punches, public.time_marks, public.justifications
  from service_role;

comment on table public.punches is
  'Registros legados; leitura administrativa via backend autenticado e service_role, sem DML direto da chave de serviço.';
comment on table public.time_marks is
  'Marcações REP-P originais e imutáveis; leitura administrativa via backend autenticado e service_role.';
comment on table public.justifications is
  'Justificativas com auditoria e cancelamento lógico; leitura administrativa via backend autenticado e service_role.';

commit;
