-- IMFY (Lab > IMFY) history: let the IMFY gateway reach the imfy schema through the REST API.
-- The data and the real functions live in schema `imfy` (not exposed to the API). These thin public
-- wrappers keep the gateway's existing calls (/rest/v1/rpc/imfy_*) working. Only service_role
-- (the gateway's secret key, server-side) may call them; each one still checks p_secret in the DB.

create or replace function public.imfy_save_run(
  p_secret text, p_device text, p_title text, p_input text, p_final text, p_brief text, p_cost numeric, p_elapsed numeric)
returns uuid language sql security definer set search_path = '' as $$
  select imfy.imfy_save_run(p_secret, p_device, p_title, p_input, p_final, p_brief, p_cost, p_elapsed)
$$;

create or replace function public.imfy_list_runs(p_secret text, p_device text)
returns table (id uuid, title text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from imfy.imfy_list_runs(p_secret, p_device)
$$;

create or replace function public.imfy_get_run(p_secret text, p_device text, p_id uuid)
returns table (id uuid, title text, input text, final text, brief text, cost_krw numeric, elapsed_sec numeric, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from imfy.imfy_get_run(p_secret, p_device, p_id)
$$;

create or replace function public.imfy_delete_run(p_secret text, p_device text, p_id uuid)
returns void language sql security definer set search_path = '' as $$
  select imfy.imfy_delete_run(p_secret, p_device, p_id)
$$;

revoke all on function public.imfy_save_run(text,text,text,text,text,text,numeric,numeric) from public, anon, authenticated;
revoke all on function public.imfy_list_runs(text,text) from public, anon, authenticated;
revoke all on function public.imfy_get_run(text,text,uuid) from public, anon, authenticated;
revoke all on function public.imfy_delete_run(text,text,uuid) from public, anon, authenticated;
grant execute on function public.imfy_save_run(text,text,text,text,text,text,numeric,numeric) to service_role;
grant execute on function public.imfy_list_runs(text,text) to service_role;
grant execute on function public.imfy_get_run(text,text,uuid) to service_role;
grant execute on function public.imfy_delete_run(text,text,uuid) to service_role;

-- the inner functions are only for the wrappers above
revoke all on function imfy.imfy_check(text) from public;
revoke all on function imfy.imfy_save_run(text,text,text,text,text,text,numeric,numeric) from public;
revoke all on function imfy.imfy_list_runs(text,text) from public;
revoke all on function imfy.imfy_get_run(text,text,uuid) from public;
revoke all on function imfy.imfy_delete_run(text,text,uuid) from public;
