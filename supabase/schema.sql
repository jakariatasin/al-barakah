-- ============================================================================
-- আল-বারাকাহ ওয়েলফেয়ার অ্যাসোসিয়েশন — মূল ডেটাবেজ স্কিমা (প্রথম ইনস্টল)
-- Supabase → SQL Editor-এ পুরো ফাইলটি একবার চালান।
-- ফাইলটি বারবার চালানো নিরাপদ: নতুন কিছু যোগ হয়, পুরোনো ডেটা নষ্ট হয় না।
--
-- এরপর supabase/migrations/ ফোল্ডারের ফাইলগুলো নামের ক্রমে চালান:
--   001_finance_aggregates.sql
--   002_security_access.sql
--   003_investments_audit.sql
--   004_admin_summaries_and_member_access.sql
-- ইতিমধ্যে চালু ডেটাবেজে শুধু মাইগ্রেশনগুলো চালান; এই schema.sql আবার চালানোর
-- দরকার নেই। বিস্তারিত README.md-এ।
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- সদস্য ----
create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  auth_id uuid unique references auth.users on delete set null,
  member_no int unique not null,
  name text not null,
  phone text unique,
  rate int not null check (rate in (1000, 2000)),
  is_admin boolean not null default false,
  active boolean not null default true,
  address text,
  joined_on date not null default '2026-01-01',
  created_at timestamptz not null default now()
);

alter table members add column if not exists active boolean not null default true;
alter table members add column if not exists address text;
alter table members add column if not exists joined_on date not null default '2026-01-01';
alter table members add column if not exists created_at timestamptz not null default now();

-- ---------------------------------------------------------------- জমা ----
create table if not exists deposits (
  id bigint generated always as identity primary key,
  member_id uuid not null references members on delete cascade,
  kind text not null check (kind in ('monthly', 'annual')),
  period date not null,
  amount numeric(14, 2) not null check (amount > 0),
  received_on date,
  method text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  reversed_at timestamptz,
  reversed_by uuid,
  reversal_reason text
);

alter table deposits add column if not exists reversed_at timestamptz;
alter table deposits add column if not exists reversed_by uuid;
alter table deposits add column if not exists reversal_reason text;

-- পুরোনো সংস্করণের unique constraint সরিয়ে শুধু সক্রিয় জমার জন্য unique
alter table deposits drop constraint if exists deposits_member_id_kind_period_key;
create unique index if not exists deposits_active_period
  on deposits (member_id, kind, period) where reversed_at is null;
create index if not exists deposits_member_idx on deposits (member_id);
create index if not exists deposits_received_idx on deposits (received_on);

-- ---------------------------------------------------------------- বার্তা ----
create table if not exists messages (
  id bigint generated always as identity primary key,
  member_id uuid not null references members on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_member_idx on messages (member_id);

-- ---------------------------------------------------------------- প্রকল্প ----
create table if not exists projects (
  id bigint generated always as identity primary key,
  title text not null,
  summary text,
  description text,
  status text not null default 'ongoing' check (status in ('planned', 'ongoing', 'completed')),
  budget numeric(14, 2),
  start_on date,
  end_on date,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- নথিপত্র ----
create table if not exists documents (
  id bigint generated always as identity primary key,
  title text not null,
  category text,
  url text not null,
  note text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- ঘোষণা ----
create table if not exists announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null,
  published boolean not null default true,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- মতামত ----
create table if not exists opinions (
  id bigint generated always as identity primary key,
  member_id uuid references members on delete set null,
  name text not null,
  phone text,
  subject text,
  body text not null,
  status text not null default 'new' check (status in ('new', 'read', 'answered')),
  reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists opinions_status_idx on opinions (status);

-- ---------------------------------------------------------------- বিনিয়োগ ----
create table if not exists investments (
  id bigint generated always as identity primary key,
  member_id uuid not null references members on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  purpose text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'closed')),
  requested_on date not null default current_date,
  approved_on date,
  approved_by uuid,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists investments_member_idx on investments (member_id);

create table if not exists installments (
  id bigint generated always as identity primary key,
  investment_id bigint not null references investments on delete cascade,
  due_on date not null,
  amount numeric(14, 2) not null check (amount > 0),
  paid_on date,
  method text,
  created_at timestamptz not null default now()
);
create index if not exists installments_investment_idx on installments (investment_id);

-- ---------------------------------------------------------------- আয়-ব্যয় ----
create table if not exists ledger (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('income', 'expense')),
  category text,
  amount numeric(14, 2) not null check (amount > 0),
  happened_on date not null default current_date,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- অডিট লগ ----
create table if not exists audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  actor_name text,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_log (created_at desc);

-- ---------------------------------------------------------------- সেটিংস ----
create table if not exists settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- ফাংশন
-- ============================================================================

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where auth_id = auth.uid() and is_admin);
$$;

-- লগইন করা ব্যবহারকারীর সদস্য আইডি (নিজের মতামত যাচাইয়ের জন্য)
create or replace function current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from members where auth_id = auth.uid();
$$;

-- সর্বোচ্চ ৩ জন অ্যাডমিন
create or replace function max_three_admins() returns trigger
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(1);
  if new.is_admin and (select count(*) from members where is_admin and id <> new.id) >= 3 then
    raise exception 'সর্বোচ্চ ৩ জন অ্যাডমিন থাকতে পারবেন';
  end if;
  return new;
end $$;

drop trigger if exists admin_limit on members;
create trigger admin_limit before insert or update on members
  for each row execute function max_three_admins();

-- পাবলিক পরিসংখ্যান (হোম পাতা) — শুধু যোগফল, কোনো ব্যক্তিগত তথ্য নয়
create or replace function public_stats() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'members', (select count(*) from members where active),
    'savings', (select coalesce(sum(amount), 0) from deposits where reversed_at is null),
    'projects', (select count(*) from projects where published),
    'fund', (select coalesce(sum(case when kind = 'income' then amount else -amount end), 0) from ledger)
  );
$$;

-- সদস্য প্যানেলে সমিতির মোট সঞ্চয়
create or replace function association_total() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0) from deposits where reversed_at is null;
$$;

-- জমা তোলা (শুধু অ্যাডমিন)
create or replace function record_deposit(
  p_member uuid, p_kind text, p_months int, p_date date, p_method text
) returns void language plpgsql security definer set search_path = public as $$
declare
  m members;
  msg text;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into m from members where id = p_member for update;
  if m.id is null then raise exception 'সদস্য পাওয়া যায়নি'; end if;
  if not m.active then raise exception 'সদস্যটি নিষ্ক্রিয় অবস্থায় আছে'; end if;

  if p_date is null then p_date := current_date; end if;

  if p_kind = 'monthly' then
    if p_months is null or p_months < 1 or p_months > 24 then
      raise exception 'মাসের সংখ্যা ১ থেকে ২৪ হতে হবে';
    end if;

    -- ২০২৬ জানুয়ারি থেকে শুরু করে প্রথম যেসব মাসের জমা নেই, সেগুলো আগে পূরণ হয়
    with latest as (
      select coalesce(max(period), date '2025-12-01') as last
      from deposits
      where member_id = m.id and kind = 'monthly' and reversed_at is null
    ),
    candidates as (
      select generate_series(
        date '2026-01-01',
        (select last from latest) + make_interval(months => p_months),
        interval '1 month'
      )::date as p
    ),
    free as (
      select c.p
      from candidates c
      where not exists (
        select 1 from deposits d
        where d.member_id = m.id and d.kind = 'monthly'
          and d.period = c.p and d.reversed_at is null
      )
      order by c.p
      limit p_months
    )
    insert into deposits (member_id, kind, period, amount, received_on, method)
    select m.id, 'monthly', p, m.rate, p_date, p_method from free;

    msg := format('আপনার %s টাকা (%s মাসের সঞ্চয়) জমা হয়েছে।', m.rate * p_months, p_months);

  elsif p_kind = 'annual' then
    if exists (
      select 1 from deposits
      where member_id = m.id and kind = 'annual'
        and period = date_trunc('year', p_date)::date and reversed_at is null
    ) then
      raise exception 'এই বছরের এককালীন জমা আগেই নেওয়া হয়েছে';
    end if;

    insert into deposits (member_id, kind, period, amount, received_on, method)
    values (m.id, 'annual', date_trunc('year', p_date)::date, m.rate * 5, p_date, p_method);

    msg := format('আপনার বার্ষিক এককালীন %s টাকা জমা হয়েছে।', m.rate * 5);
  else
    raise exception 'জমার ধরন সঠিক নয়';
  end if;

  insert into messages (member_id, body) values (m.id, msg);
end $$;

-- ভুল জমা বাতিল (মুছে ফেলা নয়)
create or replace function reverse_deposit(p_deposit bigint, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  d deposits;
  reason text;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into d from deposits where id = p_deposit for update;
  if d.id is null then raise exception 'জমা পাওয়া যায়নি'; end if;
  if d.reversed_at is not null then raise exception 'এই জমা আগেই বাতিল হয়েছে'; end if;

  reason := nullif(btrim(coalesce(p_reason, '')), '');

  update deposits
    set reversed_at = now(), reversed_by = auth.uid(), reversal_reason = reason
    where id = d.id;

  insert into messages (member_id, body)
  values (
    d.member_id,
    format('%s তারিখের %s টাকার জমা বাতিল করা হয়েছে। কারণ: %s',
      to_char(d.period, 'DD-MM-YYYY'), d.amount, coalesce(reason, 'উল্লেখ নেই'))
  );
end $$;

-- অডিট লগ (প্রতিটি টেবিলের পরিবর্তনে স্বয়ংক্রিয়)
create or replace function log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  detail jsonb;
  actor uuid := auth.uid();
  actor_name text;
begin
  -- সার্ভার (service role) থেকে করা পরিবর্তন সার্ভার API নিজে লগ করে
  if actor is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    detail := to_jsonb(old);
  else
    detail := to_jsonb(new);
  end if;

  select name into actor_name from members where auth_id = actor;

  insert into audit_log (actor, actor_name, action, entity, entity_id, detail)
  values (actor, coalesce(actor_name, 'সিস্টেম'), tg_op, tg_table_name, detail ->> 'id', detail);

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

revoke execute on function log_change() from public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'members', 'deposits', 'projects', 'documents', 'announcements',
    'opinions', 'investments', 'installments', 'ledger'
  ] loop
    execute format('drop trigger if exists audit_%1$s on %1$s', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function log_change()',
      t
    );
  end loop;
end $$;

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table members enable row level security;
alter table deposits enable row level security;
alter table messages enable row level security;
alter table projects enable row level security;
alter table documents enable row level security;
alter table announcements enable row level security;
alter table opinions enable row level security;
alter table investments enable row level security;
alter table installments enable row level security;
alter table ledger enable row level security;
alter table audit_log enable row level security;
alter table settings enable row level security;

-- সদস্য: নিজের তথ্য, অ্যাডমিন সবার
drop policy if exists m_read on members;
create policy m_read on members for select using (auth_id = auth.uid() or is_admin());
drop policy if exists m_insert on members;
create policy m_insert on members for insert with check (is_admin());
drop policy if exists m_update on members;
create policy m_update on members for update using (is_admin()) with check (is_admin());

-- জমা: নিজের জমা, অ্যাডমিন সবার। লেখা শুধু function দিয়ে — সরাসরি নয়।
drop policy if exists d_read on deposits;
create policy d_read on deposits for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);

-- বার্তা
drop policy if exists n_read on messages;
create policy n_read on messages for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);
drop policy if exists n_insert on messages;
create policy n_insert on messages for insert with check (is_admin());

-- প্রকল্প (প্রকাশিত সবাই দেখবে)
drop policy if exists pr_read on projects;
create policy pr_read on projects for select using (published or is_admin());
drop policy if exists pr_insert on projects;
create policy pr_insert on projects for insert with check (is_admin());
drop policy if exists pr_update on projects;
create policy pr_update on projects for update using (is_admin()) with check (is_admin());
drop policy if exists pr_delete on projects;
create policy pr_delete on projects for delete using (is_admin());

-- নথিপত্র
drop policy if exists doc_read on documents;
create policy doc_read on documents for select using (published or is_admin());
drop policy if exists doc_insert on documents;
create policy doc_insert on documents for insert with check (is_admin());
drop policy if exists doc_update on documents;
create policy doc_update on documents for update using (is_admin()) with check (is_admin());
drop policy if exists doc_delete on documents;
create policy doc_delete on documents for delete using (is_admin());

-- ঘোষণা
drop policy if exists ann_read on announcements;
create policy ann_read on announcements for select using (published or is_admin());
drop policy if exists ann_insert on announcements;
create policy ann_insert on announcements for insert with check (is_admin());
drop policy if exists ann_update on announcements;
create policy ann_update on announcements for update using (is_admin()) with check (is_admin());
drop policy if exists ann_delete on announcements;
create policy ann_delete on announcements for delete using (is_admin());

-- মতামত: যে কেউ পাঠাতে পারে (অতিথি হলে member_id খালি), অ্যাডমিন পড়ে/উত্তর দেয়
drop policy if exists op_insert on opinions;
create policy op_insert on opinions for insert with check (
  member_id is null or member_id = current_member_id()
);
drop policy if exists op_read on opinions;
create policy op_read on opinions for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);
drop policy if exists op_update on opinions;
create policy op_update on opinions for update using (is_admin()) with check (is_admin());
drop policy if exists op_delete on opinions;
create policy op_delete on opinions for delete using (is_admin());

-- বিনিয়োগ: সদস্য নিজে আবেদন করতে পারে, অনুমোদন অ্যাডমিন
drop policy if exists inv_read on investments;
create policy inv_read on investments for select using (
  is_admin() or member_id in (select id from members where auth_id = auth.uid())
);
drop policy if exists inv_member_insert on investments;
create policy inv_member_insert on investments for insert with check (
  status = 'pending'
  and member_id in (select id from members where auth_id = auth.uid())
);
drop policy if exists inv_admin_insert on investments;
create policy inv_admin_insert on investments for insert with check (is_admin());
drop policy if exists inv_admin_update on investments;
create policy inv_admin_update on investments for update using (is_admin()) with check (is_admin());
drop policy if exists inv_admin_delete on investments;
create policy inv_admin_delete on investments for delete using (is_admin());

-- কিস্তি: নিজের বিনিয়োগের কিস্তি দেখা যায়, পরিবর্তন অ্যাডমিন
drop policy if exists ins_read on installments;
create policy ins_read on installments for select using (
  is_admin() or investment_id in (
    select i.id from investments i
    where i.member_id in (select id from members where auth_id = auth.uid())
  )
);
drop policy if exists ins_admin on installments;
create policy ins_admin on installments for all using (is_admin()) with check (is_admin());

-- আয়-ব্যয় ও অডিট: শুধু অ্যাডমিন
drop policy if exists led_admin on ledger;
create policy led_admin on ledger for all using (is_admin()) with check (is_admin());

drop policy if exists audit_read on audit_log;
create policy audit_read on audit_log for select using (is_admin());

-- সেটিংস: সবাই পড়তে পারে, অ্যাডমিন বদলাতে পারে
drop policy if exists set_read on settings;
create policy set_read on settings for select using (true);
drop policy if exists set_admin on settings;
create policy set_admin on settings for all using (is_admin()) with check (is_admin());

-- ============================================================================
-- অনুমতি (grant)
-- ============================================================================
grant usage on schema public to anon, authenticated;

grant select on projects, documents, announcements, settings to anon;
grant insert on opinions to anon;

grant select on members, deposits, messages, projects, documents, announcements,
  opinions, investments, installments, ledger, audit_log, settings to authenticated;
grant insert, update, delete on projects, documents, announcements, opinions,
  investments, installments, ledger, settings to authenticated;
grant insert on messages to authenticated;
grant update on members to authenticated;

revoke execute on function record_deposit(uuid, text, int, date, text) from public, anon;
revoke execute on function reverse_deposit(bigint, text) from public, anon;
revoke execute on function association_total() from public, anon;

grant execute on function record_deposit(uuid, text, int, date, text) to authenticated;
grant execute on function reverse_deposit(bigint, text) to authenticated;
grant execute on function association_total() to authenticated;
grant execute on function public_stats() to anon, authenticated;
