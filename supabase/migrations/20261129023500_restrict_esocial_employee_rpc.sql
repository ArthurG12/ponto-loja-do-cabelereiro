-- Remove PostgreSQL's default PUBLIC EXECUTE grant from the new RPC.
-- Only authenticated callers may reach it; the function itself enforces admin role.

begin;

revoke all on function public.admin_save_employee(uuid, text, text, text, boolean, text, text)
  from public, anon, authenticated;

grant execute on function public.admin_save_employee(uuid, text, text, text, boolean, text, text)
  to authenticated;

commit;
