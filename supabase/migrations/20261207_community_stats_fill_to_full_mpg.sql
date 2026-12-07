-- Community "Cost per mile by blend": mpg by the fill-to-full method, as History in the next version (next/calc.js).
-- Applied Dec 7, 2026 with Jason's OK.
--
-- Before: each fill to full's mpg was the miles since the fill just before it over that fill's gallons only, so a
-- partial fill made it read low (400 miles on 3 + 9 gallons counted as 200 miles on 9 gallons, 22.2 mpg instead of
-- 33.3). Now: miles since the last fill to full over every gallon put in since, partial fills included. Fills are
-- taken in History's order (a missing odometer first on its day). No mpg when either fill to full lacks an odometer.
--
-- Everything else is as it was: the same owners, blend ranges, cost per mile, grades, stations and on-target share,
-- and the same rule that a range shows only with 3 or more fills from 2 or more owners. This is the first migration
-- for community_stats; before it, the function was made in the dashboard. Owner, grants (authenticated, service_role)
-- and SECURITY DEFINER with search_path 'public' stay as they were.
create or replace function public.community_stats(p_days integer default 90)
 returns json
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with sharing as (
    select p.id, coalesce(p.settings->>'gasGrade', '93') as grade
    from public.profiles p
    where p.status = 'approved' and not p.flagged and coalesce((p.settings->>'share')::boolean, false)
  ),
  base as (
    select f.id, f.user_id, f.date, f.odometer, f."full", coalesce(f.target, 40) as target, s.grade,
      (select coalesce(sum(coalesce((x->>'total')::numeric, (x->>'gallons')::numeric * (x->>'price')::numeric)), 0) from jsonb_array_elements(f.stops) x) as cost,
      (select coalesce(sum((x->>'gallons')::numeric), 0) from jsonb_array_elements(f.stops) x) as gallons,
      f.odometer - lag(f.odometer) over w as miles,
      coalesce(f.sensor_after,
        case when lead(f.odometer) over w - f.odometer <= 450 then lead(f.sensor_before) over w end) as blend,
      -- The fills to full before this one: a stretch is the fills after one fill to full, up to and including the next.
      count(*) filter (where f."full") over (m rows between unbounded preceding and 1 preceding) as seg
    from public.fills f join sharing s on s.id = f.user_id
    window w as (partition by f.user_id order by f.date, f.odometer),
           m as (partition by f.user_id order by f.date, f.odometer nulls first, f.id)
  ),
  fulls as (
    select id, odometer - lag(odometer) over (partition by user_id order by date, odometer nulls first, id) as full_miles
    from base where "full"
  ),
  stretch as (select user_id, seg, sum(gallons) as gallons from base group by user_id, seg),
  f as (
    select b.*,
      case when b."full" and fu.full_miles > 0 and st.gallons > 0 then fu.full_miles end as mpg_miles,
      case when b."full" and fu.full_miles > 0 and st.gallons > 0 then st.gallons end as mpg_gallons
    from base b
    left join fulls fu on fu.id = b.id
    left join stretch st on st.user_id = b.user_id and st.seg = b.seg
  ),
  recent as (select * from f where p_days is null or date >= current_date - p_days),
  buckets as (
    select case when blend < 35 then 'E30 to E34' when blend < 45 then 'E35 to E44' when blend < 55 then 'E45 to E54' else 'E55 and up' end as label,
           min(blend) as lo, sum(cost) filter (where miles > 0) / nullif(sum(miles) filter (where miles > 0), 0) as cpm,
           sum(mpg_miles) / nullif(sum(mpg_gallons), 0) as mpg,
           count(*) as n, count(distinct user_id) as owners
    from recent where blend is not null group by 1
  ),
  grades as (
    select grade, sum(cost) filter (where miles > 0) / nullif(sum(miles) filter (where miles > 0), 0) as cpm, count(*) as n, count(distinct user_id) as owners
    from recent group by grade
  )
  select case when public.is_approved() then json_build_object(
    'owners', (select count(*) from sharing),
    'stations', coalesce((select json_agg(json_build_object('name', display_name, 'value', round(value), 'sd', round(sd), 'n', n_fills, 'owners', n_owners,
        'switch_date', switch_date, 'switch_from', round(switch_from), 'switch_to', round(switch_to)) order by n_fills desc)
        from public.station_estimates where n_owners >= 1), '[]'::json),
    'blends', coalesce((select json_agg(json_build_object('label', label, 'cpm', round(cpm, 3), 'mpg', round(mpg, 1), 'n', n) order by lo)
        from buckets where n >= 3 and owners >= 2), '[]'::json),
    'grades', coalesce((select json_agg(json_build_object('grade', grade, 'cpm', round(cpm, 3), 'n', n) order by grade)
        from grades where n >= 3 and owners >= 2 and cpm is not null), '[]'::json),
    'on_target', (select case when count(*) >= 3 and count(distinct user_id) >= 2
        then round(100.0 * count(*) filter (where abs(blend - target) <= 3) / count(*)) end from recent where blend is not null)
  ) end
$function$;
