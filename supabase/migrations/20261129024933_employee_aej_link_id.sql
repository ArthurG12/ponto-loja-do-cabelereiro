-- Stable numeric AEJ identifier for each employee vínculo.
-- The database assigns IDs; the application never derives them from personal data.
begin;
alter table public.employees
  add column aej_link_id bigint generated always as identity;
alter table public.employees
  add constraint employees_aej_link_id_unique unique (aej_link_id);
comment on column public.employees.aej_link_id is
  'Identificador numérico estável do vínculo para os registros AEJ 002; gerado pelo banco e não substitui o UUID interno.';
commit;
