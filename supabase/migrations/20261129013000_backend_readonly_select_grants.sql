-- Restore the backend's minimum read access without reopening direct writes.
-- service_role must read these tables for employee listing, admin authorization,
-- and AFD employer/establishment metadata. RLS remains bypassed only by this
-- trusted server credential; no browser role receives these grants.

begin;

grant select on table public.employees, public.establishments, public.profiles
  to service_role;

revoke insert, update, delete on table public.employees, public.establishments, public.profiles
  from service_role;

commit;
