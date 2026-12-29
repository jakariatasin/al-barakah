-- ============================================================================
-- 004_admin_summaries_and_member_access.sql
-- Apply after 001_finance_aggregates.sql, 002_security_access.sql and
-- 003_investments_audit.sql. Safe to re-run. Does not drop tables or delete data.
--
-- 1. Recreate admin_member_summaries() with the signature the admin panel calls:
--    no parameters, jsonb array of member finance summaries.
--    Admins only (is_admin() inside the function). Not executable by anon.
-- 2. Hide projects, documents, announcements and public_stats from anonymous
--    visitors. Logged-in active members and admins can still read published rows.
-- 3. Keep settings readable so "আমাদের সম্পর্কে" and "যোগাযোগ" still work.
-- 4. If a membership-application table exists from an older deployment, keep
--    the rows and block new anonymous inserts.
-- ============================================================================

do $$
begin
  if to_regprocedure('public.member_finance_summary(uuid)') is null then
    raise exception 'Apply supabase/migrations/001_finance_aggregates.sql before 004';
  end if;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Apply supabase/schema.sql and migrations 001-003 before 004';
  end if;
  if to_regprocedure('public.is_active_member()') is null then
    raise exception 'Apply supabase/migrations/002_security_access.sql before 004';
  end if;
end $$;

-- ---------------------------------------------------------------- summaries --
create or replace function admin_member_summaries()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  rec members;
  out jsonb := '[]'::jsonb;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  for rec in select * from members order by member_no loop
    out := out || jsonb_build_array(member_finance_summary(rec.id));
  end loop;
  return out;
end;
$$;

revoke execute on function admin_member_summaries() from public, anon;
grant execute on function admin_member_summaries() to authenticated;

-- Association snapshot is for signed-in members and admins only.
revoke execute on function public_stats() from public, anon;
grant execute on function public_stats() to authenticated;

-- ---------------------------------------------------------------- content RLS --
drop policy if exists pr_read on projects;
create policy pr_read on projects for select using (
  is_admin() or (is_active_member() and published)
);

drop policy if exists doc_read on documents;
create policy doc_read on documents for select using (
  is_admin() or (is_active_member() and published)
);

drop policy if exists ann_read on announcements;
create policy ann_read on announcements for select using (
  is_admin() or (is_active_member() and published)
);

revoke select on projects, documents, announcements from anon;
grant select on projects, documents, announcements to authenticated;

-- Contact and about pages still read organisation settings.
grant select on settings to anon, authenticated;

-- ------------------------------------------- membership applications (keep) --
-- Older deployments may have stored public membership applications. Keep the
-- table and rows; stop new anonymous submissions.
do $$
declare
  t text;
  pol record;
begin
  foreach t in array array[
    'membership_applications',
    'member_applications',
    'applications',
    'join_requests',
    'membership_requests',
    'member_requests'
  ] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from anon, authenticated, public', t);
    execute format('grant select on table %I to authenticated', t);

    for pol in
      select policyname
      from pg_policies
      where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy if exists %I on %I', pol.policyname, t);
    end loop;

    execute format(
      'create policy %I on %I for select using (is_admin())',
      t || '_admin_read',
      t
    );
  end loop;
end $$;

notify pgrst, 'reload schema';
