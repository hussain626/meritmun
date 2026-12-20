-- Dais portal access for committee secretariat members.
--
-- A secretariat member (a committee chair, shown on the public committee
-- page) can be given a MERITMUN Gavel login from /admin/secretariat-hods.
-- Their email lives on their profile, never on this table: secretariat rows
-- are publicly readable. The row only links to the profile.
--
-- Needs supabase/meritmungavel.sql (or 017_dais_roles.sql plus the
-- dais_assignments table) to have run first.

alter table public.secretariat_members
  add column if not exists profile_id uuid unique
    references public.profiles (id) on delete set null;

-- When the welcome or a new-password email was last sent, for the admin list.
alter table public.secretariat_members
  add column if not exists portal_invited_at timestamptz;
