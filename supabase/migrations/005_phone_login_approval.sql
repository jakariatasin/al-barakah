-- ============================================================================
-- 005_phone_login_approval.sql
-- Apply after 004_admin_summaries_and_member_access.sql. Safe to re-run.
-- Does not delete members, deposits, or other finance rows.
-- Does not remove existing Auth users; that is a separate manual script.
--
-- 1. Store member phones as 11-digit 01XXXXXXXXX and keep names unchanged.
-- 2. Member 17 is left as-is (no phone assigned here).
-- 3. Login approval: pending sign-ups cannot use member data until approved.
-- 4. Only member_no 0 (Sanaullah) may be admin.
-- 5. Anonymous visitors cannot read members-facing tables. Signup eligibility
--    is a rate-limited security-definer RPC that returns only eligibility + name.
-- ============================================================================

do $$
begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Apply migrations 001-004 before 005';
  end if;
  if to_regclass('public.request_limits') is null then
    raise exception 'Apply 002_security_access.sql before 005';
  end if;
end $$;

-- ---------------------------------------------------------------- columns --
alter table members add column if not exists login_status text;
alter table members add column if not exists login_requested_at timestamptz;

update members
set login_status = case
  when auth_id is not null then 'approved'
  else 'none'
end
where login_status is null;

alter table members alter column login_status set default 'none';
alter table members alter column login_status set not null;

alter table members drop constraint if exists members_login_status_check;
alter table members add constraint members_login_status_check
  check (login_status in ('none', 'pending', 'approved', 'rejected'));

-- ---------------------------------------------------------------- phones --
create or replace function normalize_bd_phone(p_phone text)
returns text
language plpgsql
immutable
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  local text;
begin
  if digits = '' then
    return null;
  end if;
  local := digits;
  if local like '880%' and length(local) = 13 then
    local := '0' || substr(local, 4);
  end if;
  if length(local) = 10 and local like '1%' then
    local := '0' || local;
  end if;
  if local ~ '^01[3-9][0-9]{8}$' then
    return local;
  end if;
  return null;
end;
$$;

-- Keep names unchanged. Member 17 is intentionally omitted.
update members set phone = '01814531782' where member_no = 100;
update members set phone = '01881707874' where member_no = 200;
update members set phone = '01647667740' where member_no = 4;
update members set phone = '01989542073' where member_no = 0;
update members set phone = '01660102945' where member_no = 39;
update members set phone = '01999864022' where member_no = 1;
update members set phone = '01889774500' where member_no = 7;
update members set phone = '01617138149' where member_no = 8;
update members set phone = '01625626721' where member_no = 9;
update members set phone = '01608727799' where member_no = 10;
update members set phone = '01844851055' where member_no = 11;
update members set phone = '01860912010' where member_no = 12;
update members set phone = '01833792795' where member_no = 13;
update members set phone = '01954325998' where member_no = 14;
update members set phone = '01637560263' where member_no = 15;
update members set phone = '01736820864' where member_no = 16;
update members set phone = '01305775411' where member_no = 18;
update members set phone = '01604755434' where member_no = 26;
update members set phone = '01608755440' where member_no = 20;
update members set phone = '01794727349' where member_no = 24;
update members set phone = '01830917661' where member_no = 22;
update members set phone = '01641141481' where member_no = 23;
update members set phone = '01636244730' where member_no = 21;
update members set phone = '01300306400' where member_no = 19;
update members set phone = '01576543437' where member_no = 25;
update members set phone = '01615604849' where member_no = 27;
update members set phone = '01830471482' where member_no = 28;
update members set phone = '01818452183' where member_no = 29;
update members set phone = '01717633454' where member_no = 30;

update members
set phone = normalize_bd_phone(phone)
where phone is not null
  and member_no <> 17
  and normalize_bd_phone(phone) is not null
  and phone is distinct from normalize_bd_phone(phone);

-- Sanaullah is the only admin. Insert member 0 only if that row is missing.
insert into members (member_no, name, phone, rate, is_admin, active, login_status)
select 0, 'সানাউল্লাহ', '01989542073', 1000, true, true, 'none'
where not exists (select 1 from members where member_no = 0);

update members
set is_admin = (member_no = 0),
    phone = case when member_no = 0 then '01989542073' else phone end,
    active = case when member_no = 0 then true else active end;

alter table members drop constraint if exists members_phone_normalized;
alter table members add constraint members_phone_normalized
  check (phone is null or phone ~ '^01[3-9][0-9]{8}$');

create unique index if not exists members_phone_normalized_uidx
  on members (phone)
  where phone is not null;

-- ---------------------------------------------------------------- helpers --
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where auth_id = auth.uid()
      and is_admin
      and active
      and login_status = 'approved'
      and member_no = 0
  );
$$;

create or replace function is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where auth_id = auth.uid()
      and active
      and login_status = 'approved'
  );
$$;

create or replace function current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members
  where auth_id = auth.uid()
    and login_status = 'approved'
    and active;
$$;

create or replace function only_one_admin() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_admin and new.member_no <> 0 then
    raise exception 'শুধু সদস্য নং ০ অ্যাডমিন হতে পারেন';
  end if;
  if new.member_no = 0 then
    new.is_admin := true;
  end if;
  return new;
end;
$$;

drop trigger if exists admin_limit on members;
drop trigger if exists only_one_admin on members;
create trigger only_one_admin
  before insert or update on members
  for each row execute function only_one_admin();

-- ---------------------------------------------------------------- signup RPC --
create or replace function check_signup_eligibility(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := normalize_bd_phone(p_phone);
  rec members;
  v_window timestamptz := date_trunc('hour', now());
  hits int;
  v_bucket text;
begin
  if v_phone is null then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'invalid',
      'message', 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন 01712345678)।'
    );
  end if;

  v_bucket := 'signup-check:' || v_phone;
  insert into request_limits (bucket, window_start, hit_count)
  values (v_bucket, v_window, 1)
  on conflict (bucket, window_start)
  do update set hit_count = request_limits.hit_count + 1
  returning hit_count into hits;

  if hits > 8 then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'rate_limited',
      'message', 'অল্প সময়ে অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।'
    );
  end if;

  select * into rec from members where members.phone = v_phone;
  if rec.id is null then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'not_member',
      'message', 'এই মোবাইল নম্বর সমিতির সদস্য তালিকায় নেই। সাইন আপ করা যাবে না।'
    );
  end if;
  if not rec.active then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'inactive',
      'message', 'এই সদস্যপদ নিষ্ক্রিয়। অ্যাডমিনের সঙ্গে যোগাযোগ করুন।'
    );
  end if;
  if rec.login_status = 'pending' then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'pending',
      'message', 'এই নম্বরের সাইন আপ ইতিমধ্যে অনুমোদনের অপেক্ষায় আছে।'
    );
  end if;
  if rec.auth_id is not null and rec.login_status = 'approved' then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'already_registered',
      'message', 'এই নম্বরে ইতিমধ্যে লগইন অ্যাকাউন্ট আছে। লগইন করুন।'
    );
  end if;
  if rec.auth_id is not null then
    return jsonb_build_object(
      'eligible', false,
      'reason', 'already_registered',
      'message', 'এই নম্বরে ইতিমধ্যে লগইন অ্যাকাউন্ট আছে। লগইন করুন।'
    );
  end if;

  return jsonb_build_object(
    'eligible', true,
    'reason', 'ok',
    'name', rec.name,
    'message', 'নাম মিলেছে। পাসওয়ার্ড দিয়ে সাইন আপ সম্পন্ন করুন।'
  );
end;
$$;

create or replace function attach_signup(p_auth uuid, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := normalize_bd_phone(p_phone);
  rec members;
  approved boolean;
begin
  if p_auth is null or v_phone is null then
    raise exception 'সাইন আপ তথ্য সঠিক নয়';
  end if;

  select * into rec from members where members.phone = v_phone for update;
  if rec.id is null then
    raise exception 'এই মোবাইল নম্বর সমিতির সদস্য তালিকায় নেই';
  end if;
  if not rec.active then
    raise exception 'এই সদস্যপদ নিষ্ক্রিয়';
  end if;
  if rec.auth_id is not null then
    raise exception 'এই নম্বরে ইতিমধ্যে লগইন অ্যাকাউন্ট আছে';
  end if;

  approved := rec.member_no = 0 and rec.phone = '01989542073';

  update members
  set auth_id = p_auth,
      login_status = case when approved then 'approved' else 'pending' end,
      login_requested_at = now(),
      must_change_password = false,
      is_admin = approved,
      updated_at = now()
  where id = rec.id
  returning * into rec;

  return jsonb_build_object(
    'member_id', rec.id,
    'member_no', rec.member_no,
    'name', rec.name,
    'login_status', rec.login_status,
    'is_admin', rec.is_admin
  );
end;
$$;

create or replace function review_signup(p_member uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rec members;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  select * into rec from members where id = p_member for update;
  if rec.id is null then
    raise exception 'সদস্য পাওয়া যায়নি';
  end if;
  if rec.login_status <> 'pending' then
    raise exception 'এই সাইন আপ পর্যালোচনার অপেক্ষায় নেই';
  end if;

  update members
  set login_status = case when p_approve then 'approved' else 'rejected' end,
      auth_id = case when p_approve then auth_id else null end,
      updated_at = now()
  where id = rec.id
  returning * into rec;

  return jsonb_build_object(
    'member_id', rec.id,
    'auth_id', rec.auth_id,
    'login_status', rec.login_status
  );
end;
$$;

create or replace function unlink_member_login(p_member uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rec members;
  old_auth uuid;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  select * into rec from members where id = p_member for update;
  if rec.id is null then
    raise exception 'সদস্য পাওয়া যায়নি';
  end if;
  if rec.member_no = 0 then
    raise exception 'অ্যাডমিনের লগইন এখান থেকে খোলা যাবে না';
  end if;

  old_auth := rec.auth_id;
  update members
  set auth_id = null,
      login_status = 'none',
      login_requested_at = null,
      must_change_password = false,
      updated_at = now()
  where id = rec.id;

  return jsonb_build_object('member_id', rec.id, 'auth_id', old_auth);
end;
$$;

-- Pending users may read only their own row so the pending screen can load.
drop policy if exists m_read on members;
create policy m_read on members for select using (
  auth_id = auth.uid() or is_admin()
);

drop policy if exists d_read on deposits;
create policy d_read on deposits for select using (
  is_admin() or (
    is_active_member()
    and member_id in (select id from members where auth_id = auth.uid())
  )
);

drop policy if exists n_read on messages;
create policy n_read on messages for select using (
  is_admin() or (
    is_active_member()
    and member_id in (select id from members where auth_id = auth.uid())
  )
);

-- About and contact stay public, so organisation settings remain readable.
drop policy if exists set_read on settings;
create policy set_read on settings for select using (true);

-- ---------------------------------------------------------------- grants --
grant select on settings to anon, authenticated;
revoke execute on function public_stats() from public, anon;
grant execute on function public_stats() to authenticated;

revoke execute on function check_signup_eligibility(text) from public;
grant execute on function check_signup_eligibility(text) to anon, authenticated;

revoke execute on function attach_signup(uuid, text) from public, anon, authenticated;
do $$
begin
  grant execute on function attach_signup(uuid, text) to service_role;
exception
  when undefined_object then null;
end $$;
revoke execute on function review_signup(uuid, boolean) from public, anon;
grant execute on function review_signup(uuid, boolean) to authenticated;
revoke execute on function unlink_member_login(uuid) from public, anon;
grant execute on function unlink_member_login(uuid) to authenticated;
revoke execute on function normalize_bd_phone(text) from public, anon;
grant execute on function normalize_bd_phone(text) to authenticated;

notify pgrst, 'reload schema';
