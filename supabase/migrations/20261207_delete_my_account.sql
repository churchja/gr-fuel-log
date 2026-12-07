-- "Delete my account" for the next version of GR Fuel Log (next/). NOT APPLIED YET: apply only once Jason approves.
-- A member deletes their own sign-in. Everything that's theirs goes with it through the existing foreign keys:
-- profiles, fills, oil_changes, car_model, my_stations, devices, receipt_reads and partner_access cascade on delete;
-- stations they added and their sign-up log line stay, with their user id cleared (ON DELETE SET NULL).
-- The live app never calls this, so adding it changes nothing for current members.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
