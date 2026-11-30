-- The weekly backup asks for every table in the public schema, so a table added later (for example another partner
-- table) can't be left out by accident: the backup function includes any table it doesn't already know.
create or replace function public.backup_table_names()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1
$$;
revoke all on function public.backup_table_names() from public, anon, authenticated;
grant execute on function public.backup_table_names() to service_role;
