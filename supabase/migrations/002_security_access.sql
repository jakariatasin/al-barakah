-- ============================================================================
-- 002_security_access.sql
-- Apply after 001_finance_aggregates.sql. Safe to re-run.
--
-- M1: feedback constraints, initial-state trigger, rate-limit table
-- M2: deactivated admins lose privileges; inactive members cannot write
-- L2: members cannot set investment metadata
-- L3: revoke default grants, then grant the minimum
-- L8: http(s) URL checks
-- ============================================================================

-- ---------------------------------------------------------------- constraints --
alter table opinions drop constraint if exists opinions_name_len;
alter table opinions add constraint opinions_name_len
  check (char_length(btrim(name)) between 2 and 80);
alter table opinions drop constraint if exists opinions_phone_len;
alter table opinions add constraint opinions_phone_len
  check (phone is null or char_length(phone) <= 15);
alter table opinions drop constraint if exists opinions_subject_len;
alter table opinions add constraint opinions_subject_len
  check (subject is null or char_length(subject) <= 120);
alter table opinions drop constraint if exists opinions_body_len;
alter table opinions add constraint opinions_body_len
  check (char_length(btrim(body)) between 10 and 2000);
alter table opinions drop constraint if exists opinions_reply_len;
alter table opinions add constraint opinions_reply_len
  check (reply is null or char_length(reply) <= 2000);

alter table investments drop constraint if exists investments_purpose_len;
alter table investments add constraint investments_purpose_len
  check (purpose is null or char_length(purpose) <= 200);
alter table investments drop constraint if exists investments_note_len;
alter table investments add constraint investments_note_len
  check (note is null or char_length(note) <= 500);

alter table members drop constraint if exists members_name_len;
alter table members add constraint members_name_len
  check (char_length(btrim(name)) between 2 and 100);
alter table members drop constraint if exists members_address_len;
alter table members add constraint members_address_len
  check (address is null or char_length(address) <= 200);

alter table documents drop constraint if exists documents_url_http;
alter table documents add constraint documents_url_http
  check (url ~* '^https?://');

alter table messages drop constraint if exists messages_body_len;
alter table messages add constraint messages_body_len
  check (char_length(btrim(body)) between 1 and 1000);

-- Settings URLs, when present, must be http(s). Empty string is allowed.
create or replace function settings_url_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.key = 'facebook' and btrim(new.value) <> '' and new.value !~* '^https?://' then
    raise exception 'ফেসবুক লিংক http:// বা https:// দিয়ে শুরু হতে হবে';
  end if;
  return new;
end $$;

drop trigger if exists settings_url_guard on settings;
create trigger settings_url_guard
  before insert or update on settings
  for each row execute function settings_url_guard();

-- ---------------------------------------------------------------- helpers --
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where auth_id = auth.uid() and is_admin and active
  );
$$;

create or replace function current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where auth_id = auth.uid();
$$;

create or replace function is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members
    where auth_id = auth.uid() and active
  );
$$;

-- Force a clean initial state on public / member inserts.
create or replace function opinions_before_insert() returns trigger
language plpgsql set search_path = public as $$
begin
  new.status := 'new';
  new.reply := null;
  new.replied_at := null;
  new.created_at := now();
  new.name := btrim(new.name);
  new.body := btrim(new.body);
  new.subject := nullif(btrim(coalesce(new.subject, '')), '');
  new.phone := nullif(btrim(coalesce(new.phone, '')), '');
  if new.member_id is not null and new.member_id is distinct from current_member_id() then
    raise exception 'অনুমতি নেই';
  end if;
  return new;
end $$;

drop trigger if exists opinions_before_insert on opinions;
create trigger opinions_before_insert
  before insert on opinions
  for each row execute function opinions_before_insert();

create or replace function investments_before_insert() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Direct member inserts are always pending requests with clean metadata.
  if not is_admin() then
    new.status := 'pending';
    new.approved_on := null;
    new.approved_by := null;
    new.note := null;
    new.requested_on := dhaka_today();
    new.created_at := now();
    if new.member_id is distinct from current_member_id() then
      raise exception 'অনুমতি নেই';
    end if;
    if not is_active_member() then
      raise exception 'নিষ্ক্রিয় সদস্য নতুন আবেদন করতে পারবেন না';
    end if;
    if (
      select count(*) from investments
      where member_id = new.member_id and status = 'pending'
    ) >= 3 then
      raise exception 'একসঙ্গে সর্বোচ্চ ৩টি পর্যালোচনাধীন আবেদন রাখা যায়';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists investments_before_insert on investments;
create trigger investments_before_insert
  before insert on investments
  for each row execute function investments_before_insert();

-- Rate-limit buckets used by the public feedback API (service role).
create table if not exists request_limits (
  bucket text not null,
  window_start timestamptz not null,
  hit_count int not null default 1,
  primary key (bucket, window_start)
);
alter table request_limits enable row level security;
-- No policies: only the service role can read or write this table.

-- ---------------------------------------------------------------- policies --
drop policy if exists m_read on members;
create policy m_read on members for select using (
  auth_id = auth.uid() or is_admin()
);

drop policy if exists d_read on deposits;
create policy d_read on deposits for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);

drop policy if exists n_read on messages;
create policy n_read on messages for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);

drop policy if exists op_insert on opinions;
-- Public inserts go through the server API (service role). Authenticated
-- members may still insert their own row; the trigger sanitises fields.
create policy op_insert on opinions for insert with check (
  member_id is null or member_id = current_member_id()
);

drop policy if exists inv_member_insert on investments;
create policy inv_member_insert on investments for insert with check (
  status = 'pending'
  and is_active_member()
  and member_id in (select id from members where auth_id = auth.uid() and active)
);

drop policy if exists inv_admin_delete on investments;
-- Financial investment rows are not deleted from the client (M10).
drop policy if exists ins_admin on installments;
create policy ins_admin on installments for all using (is_admin()) with check (is_admin());

drop policy if exists led_admin on ledger;
create policy led_admin on ledger for select using (is_admin());
drop policy if exists led_admin_insert on ledger;
create policy led_admin_insert on ledger for insert with check (is_admin());
drop policy if exists led_admin_update on ledger;
create policy led_admin_update on ledger for update using (is_admin()) with check (is_admin());
-- No delete policy: corrections use reverse_ledger_entry().

-- ---------------------------------------------------------------- grants --
revoke all on table
  members, deposits, messages, projects, documents, announcements,
  opinions, investments, installments, ledger, audit_log, settings,
  deposit_requests, request_limits
from anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on projects, documents, announcements, settings to anon;
-- Anonymous feedback is accepted only through /api/feedback.

grant select on members, deposits, messages, projects, documents, announcements,
  opinions, investments, installments, ledger, audit_log, settings to authenticated;

grant insert, update, delete on projects, documents, announcements to authenticated;
grant insert, update, delete on opinions to authenticated;
grant insert on investments to authenticated;
grant insert on messages to authenticated;
grant insert, update on ledger to authenticated;
grant insert, update, delete on settings to authenticated;

-- Members may update only non-credential profile fields; phone / auth_id /
-- role / active stay on the server route.
revoke update on members from authenticated;
grant update (name, address) on members to authenticated;

grant insert (member_id, amount, purpose) on investments to authenticated;
grant insert (member_id, name, phone, subject, body) on opinions to authenticated;
-- Anonymous visitors submit feedback through /api/feedback, not PostgREST.

revoke execute on function is_active_member() from public, anon;
grant execute on function is_active_member() to authenticated;
grant execute on function is_admin() to anon, authenticated;
grant execute on function current_member_id() to anon, authenticated;
grant execute on function public_stats() to anon, authenticated;
