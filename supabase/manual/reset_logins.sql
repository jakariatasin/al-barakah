-- ============================================================================
-- MANUAL SCRIPT — do not add this file to auto-run migrations.
-- Run only after 005_phone_login_approval.sql, and only with explicit approval.
--
-- Purpose: remove every current Auth login so members sign up again with
-- their mobile number. Member rows, deposits, and other finance data stay.
--
-- Foreign keys / actor columns:
--   members.auth_id  → auth.users(id) ON DELETE SET NULL
--     Deleting Auth users would null auth_id automatically. This script nulls
--     it first so a failed Auth delete cannot leave half-linked members.
--   audit_log.actor, deposits.created_by, ledger.created_by,
--   deposits.reversed_by, ledger.reversed_by, installments.cancelled_by
--     These are plain uuid columns with no FK to auth.users. Deleting Auth
--     users does not delete or cascade those business rows. Old actor ids
--     remain as historical values.
--
-- After this script:
--   1. Sanaullah signs up at /signup with 01989542073.
--   2. attach_signup() auto-approves member_no 0, so he can open the admin panel.
--   3. Everyone else stays pending until he approves them.
-- ============================================================================

begin;

update public.members
set auth_id = null,
    login_status = 'none',
    login_requested_at = null,
    must_change_password = false,
    updated_at = now();

-- Child Auth tables first. Missing tables are ignored so the script can run
-- on a stub database as well as a real Supabase project.
do $$
declare
  t text;
begin
  foreach t in array array[
    'auth.refresh_tokens',
    'auth.sessions',
    'auth.mfa_amr_claims',
    'auth.mfa_challenges',
    'auth.mfa_factors',
    'auth.identities',
    'auth.one_time_tokens',
    'auth.flow_state'
  ] loop
    begin
      execute format('delete from %s', t);
    exception
      when undefined_table then null;
    end;
  end loop;
end $$;

delete from auth.users;

commit;

-- Optional one-line approval if auto-approve did not run:
-- update members set login_status = 'approved', is_admin = true, active = true
-- where member_no = 0 and phone = '01989542073';
