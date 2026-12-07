-- Lock search_key's search path (Supabase security check "Function Search Path Mutable").
-- Applied Dec 7, 2026 with Jason's OK.
-- search_key only uses built-in text functions (lower, replace, regexp_replace, btrim, coalesce), which are
-- always found, so its output doesn't change. Checked on all 7,241 stations: 0 rows differ.
-- Cost: Postgres no longer inlines it, so a full station scan takes about 180 ms instead of 147 ms.
alter function public.search_key(text) set search_path = '';
