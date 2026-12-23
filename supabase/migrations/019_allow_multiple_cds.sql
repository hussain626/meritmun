-- Let a committee have more than one Committee Director (CD) in the dais
-- portal. Drops the old limit of one; no data changes. Safe to run again.
-- Also included in supabase/meritmungavel.sql.

drop index if exists public.dais_one_cd_per_committee;
