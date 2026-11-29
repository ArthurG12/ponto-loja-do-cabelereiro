-- Index the FK introduced for auditable soft deletion of justifications.
begin;
create index if not exists justifications_voided_by_idx
  on public.justifications (voided_by);
commit;
