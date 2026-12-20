-- Dais roles: Committee Directors (cd) and Assistant Committee Directors
-- (acd) sign in at /dais/login and run one committee from the dais portal.
-- They get no admin-panel access: every admin RLS policy checks for
-- admin/eb/reviewer/academics, so these roles match none of them.
-- See context/doc/specs-daisportal.md.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'eb', 'reviewer', 'academics', 'cd', 'acd'));

-- Accounts invited from /admin/team carry their role in the auth metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invited_role text;
begin
  invited_role := coalesce(new.raw_user_meta_data ->> 'role', 'reviewer');
  if invited_role not in ('admin', 'eb', 'reviewer', 'academics', 'cd', 'acd') then
    invited_role := 'reviewer';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    invited_role
  );
  return new;
end;
$$;
