-- ============================================================================
-- 001_finance_aggregates.sql
-- Apply after supabase/schema.sql on a fresh database, or first on an already
-- deployed database. Safe to re-run.
--
-- H1: complete financial aggregates in SQL (no truncated client fetches)
-- M4: deposit idempotency
-- M5: per-member dues start date (existing members stay on 2026-01-01)
-- L1: shared dues definition
-- L6: Dhaka-time date defaults
-- ============================================================================

-- ---------------------------------------------------------------- columns --
alter table members add column if not exists dues_start_on date;
alter table members add column if not exists must_change_password boolean not null default false;
alter table members add column if not exists updated_at timestamptz not null default now();

-- Existing members keep the original January 2026 start. New rows get this
-- default until the member API writes the actual joining month.
update members
set dues_start_on = date '2026-01-01'
where dues_start_on is null;

alter table members alter column dues_start_on set default date '2026-01-01';
alter table members alter column dues_start_on set not null;

alter table deposits add column if not exists idempotency_key uuid;
-- A monthly payment writes several rows, so this index is not unique.
-- Uniqueness lives on deposit_requests.idempotency_key.
create index if not exists deposits_idempotency_key_idx
  on deposits (idempotency_key)
  where idempotency_key is not null;

create index if not exists deposits_created_id_idx on deposits (created_at desc, id desc);
create index if not exists deposits_member_period_idx on deposits (member_id, kind, period);
create index if not exists ledger_happened_id_idx on ledger (happened_on desc, id desc);
create index if not exists installments_due_id_idx on installments (due_on, id);
create index if not exists investments_created_id_idx on investments (created_at desc, id desc);

create table if not exists deposit_requests (
  idempotency_key uuid primary key,
  member_id uuid not null references members on delete cascade,
  kind text not null,
  months int,
  result jsonb not null,
  created_at timestamptz not null default now()
);

alter table deposit_requests enable row level security;

-- Ledger and installment corrections stay in history (M10).
alter table ledger add column if not exists reversed_at timestamptz;
alter table ledger add column if not exists reversed_by uuid;
alter table ledger add column if not exists reversal_reason text;

alter table installments add column if not exists cancelled_at timestamptz;
alter table installments add column if not exists cancelled_by uuid;
alter table installments add column if not exists cancel_reason text;

-- Dhaka calendar dates for fallback / direct writes (L6).
alter table investments alter column requested_on set default ((now() at time zone 'Asia/Dhaka')::date);
alter table ledger alter column happened_on set default ((now() at time zone 'Asia/Dhaka')::date);

-- ---------------------------------------------------------------- helpers --
create or replace function dhaka_today() returns date
language sql stable as $$
  select (now() at time zone 'Asia/Dhaka')::date;
$$;

-- Last month whose deposit is already due. After the 15th the current month
-- is due; on or before the 15th only previous months are due.
create or replace function dues_end_month() returns date
language sql stable as $$
  select case
    when extract(day from dhaka_today()) > 15
      then date_trunc('month', dhaka_today())::date
    else (date_trunc('month', dhaka_today()) - interval '1 month')::date
  end;
$$;

create or replace function member_dues_start(p_member members) returns date
language sql immutable as $$
  select date_trunc('month', coalesce(p_member.dues_start_on, p_member.joined_on, date '2026-01-01'))::date;
$$;

-- ---------------------------------------------------------------- summaries --
create or replace function member_finance_summary(p_member uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  m members;
  start_month date;
  end_month date;
  paid_keys text[];
  unpaid_keys text[];
  savings numeric;
  annual_paid boolean;
  yr int := extract(year from dhaka_today())::int;
begin
  select * into m from members where id = p_member;
  if m.id is null then
    raise exception 'সদস্য পাওয়া যায়নি';
  end if;

  -- Members may read only their own summary; admins may read anyone.
  if not is_admin() and m.auth_id is distinct from auth.uid() then
    raise exception 'অনুমতি নেই';
  end if;

  start_month := member_dues_start(m);
  end_month := dues_end_month();

  select coalesce(array_agg(to_char(d.period, 'YYYY-MM') order by d.period), '{}')
    into paid_keys
  from deposits d
  where d.member_id = m.id
    and d.kind = 'monthly'
    and d.reversed_at is null
    and d.period >= start_month
    and d.period <= end_month;

  select coalesce(array_agg(to_char(gs, 'YYYY-MM') order by gs), '{}')
    into unpaid_keys
  from generate_series(start_month, end_month, interval '1 month') as gs
  where start_month <= end_month
    and not exists (
      select 1 from deposits d
      where d.member_id = m.id
        and d.kind = 'monthly'
        and d.reversed_at is null
        and d.period = gs::date
    );

  select coalesce(sum(amount), 0) into savings
  from deposits
  where member_id = m.id and reversed_at is null;

  select exists (
    select 1 from deposits
    where member_id = m.id
      and kind = 'annual'
      and reversed_at is null
      and extract(year from period) = yr
  ) into annual_paid;

  return jsonb_build_object(
    'member_id', m.id,
    'savings', savings,
    'paid_keys', to_jsonb(paid_keys),
    'unpaid_keys', to_jsonb(unpaid_keys),
    'paid_count', coalesce(array_length(paid_keys, 1), 0),
    'unpaid_count', coalesce(array_length(unpaid_keys, 1), 0),
    'due', coalesce(array_length(unpaid_keys, 1), 0) * m.rate,
    'annual_amount', m.rate * 5,
    'annual_paid', annual_paid,
    'dues_start_on', m.dues_start_on,
    'rate', m.rate,
    'active', m.active
  );
end;
$$;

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

create or replace function admin_ledger_totals()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  income numeric;
  expense numeric;
  income_count int;
  expense_count int;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  select
    coalesce(sum(amount) filter (where kind = 'income'), 0),
    coalesce(sum(amount) filter (where kind = 'expense'), 0),
    count(*) filter (where kind = 'income'),
    count(*) filter (where kind = 'expense')
  into income, expense, income_count, expense_count
  from ledger
  where reversed_at is null;

  return jsonb_build_object(
    'income', income,
    'expense', expense,
    'fund', income - expense,
    'income_count', income_count,
    'expense_count', expense_count
  );
end;
$$;

create or replace function admin_monthly_collections(p_months int default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  months int := greatest(1, least(coalesce(p_months, 12), 36));
  start_month date;
  result jsonb;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  start_month := (date_trunc('month', dhaka_today()) - make_interval(months => months - 1))::date;

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.month), '[]'::jsonb)
    into result
  from (
    select
      gs::date as month,
      coalesce(sum(d.amount), 0) as total,
      count(distinct d.member_id) as member_count
    from generate_series(start_month, date_trunc('month', dhaka_today())::date, interval '1 month') as gs
    left join deposits d
      on d.reversed_at is null
     and d.received_on is not null
     and date_trunc('month', d.received_on)::date = gs::date
    group by gs
  ) x;

  return result;
end;
$$;

create or replace function admin_finance_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  month_start date := date_trunc('month', dhaka_today())::date;
  collected numeric;
  reversed_count int;
  active_deposit_count int;
  savings numeric;
begin
  if not is_admin() then
    raise exception 'অনুমতি নেই';
  end if;

  select coalesce(sum(amount), 0) into collected
  from deposits
  where reversed_at is null
    and received_on >= month_start
    and received_on < (month_start + interval '1 month');

  select count(*) into reversed_count from deposits where reversed_at is not null;
  select count(*) into active_deposit_count from deposits where reversed_at is null;
  select coalesce(sum(amount), 0) into savings from deposits where reversed_at is null;

  return jsonb_build_object(
    'savings', savings,
    'collected_this_month', collected,
    'reversed_count', reversed_count,
    'active_deposit_count', active_deposit_count,
    'ledger', admin_ledger_totals()
  );
end;
$$;

-- Preview which months a monthly deposit would fill, without writing.
create or replace function preview_deposit(
  p_member uuid, p_kind text, p_months int, p_date date
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  m members;
  start_month date;
  periods date[];
  pay_date date := coalesce(p_date, dhaka_today());
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;
  select * into m from members where id = p_member;
  if m.id is null then raise exception 'সদস্য পাওয়া যায়নি'; end if;

  if p_kind = 'annual' then
    return jsonb_build_object(
      'kind', 'annual',
      'periods', jsonb_build_array(to_char(date_trunc('year', pay_date)::date, 'YYYY-MM-DD')),
      'amount', m.rate * 5
    );
  end if;

  if p_kind <> 'monthly' then
    raise exception 'জমার ধরন সঠিক নয়';
  end if;
  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'মাসের সংখ্যা ১ থেকে ২৪ হতে হবে';
  end if;

  start_month := member_dues_start(m);

  with latest as (
    select coalesce(max(period), (start_month - interval '1 month')::date) as last
    from deposits
    where member_id = m.id and kind = 'monthly' and reversed_at is null
  ),
  candidates as (
    select generate_series(
      start_month,
      greatest((select last from latest), start_month) + make_interval(months => p_months),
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
  select coalesce(array_agg(p order by p), '{}') into periods from free;

  return jsonb_build_object(
    'kind', 'monthly',
    'periods', to_jsonb(periods),
    'amount', m.rate * coalesce(array_length(periods, 1), 0)
  );
end;
$$;

-- Replace the original void function with an idempotent jsonb version.
drop function if exists record_deposit(uuid, text, int, date, text);

create or replace function record_deposit(
  p_member uuid,
  p_kind text,
  p_months int,
  p_date date,
  p_method text,
  p_idempotency_key uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  m members;
  msg text;
  start_month date;
  periods date[];
  existing jsonb;
  result jsonb;
  pay_date date;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  if p_idempotency_key is not null then
    select result into existing from deposit_requests where idempotency_key = p_idempotency_key;
    if existing is not null then
      return existing || jsonb_build_object('replayed', true);
    end if;
  end if;

  select * into m from members where id = p_member for update;
  if m.id is null then raise exception 'সদস্য পাওয়া যায়নি'; end if;
  if not m.active then raise exception 'সদস্যটি নিষ্ক্রিয় অবস্থায় আছে'; end if;

  pay_date := coalesce(p_date, dhaka_today());

  if p_kind = 'monthly' then
    if p_months is null or p_months < 1 or p_months > 24 then
      raise exception 'মাসের সংখ্যা ১ থেকে ২৪ হতে হবে';
    end if;

    start_month := member_dues_start(m);

    with latest as (
      select coalesce(max(period), (start_month - interval '1 month')::date) as last
      from deposits
      where member_id = m.id and kind = 'monthly' and reversed_at is null
    ),
    candidates as (
      select generate_series(
        start_month,
        greatest((select last from latest), start_month) + make_interval(months => p_months),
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
    select coalesce(array_agg(p order by p), '{}') into periods from free;

    if coalesce(array_length(periods, 1), 0) = 0 then
      raise exception 'জমা করার মতো কোনো মাস পাওয়া যায়নি';
    end if;

    insert into deposits (member_id, kind, period, amount, received_on, method, idempotency_key)
    select m.id, 'monthly', p, m.rate, pay_date, p_method, p_idempotency_key
    from unnest(periods) as p;

    msg := format('আপনার %s টাকা (%s মাসের সঞ্চয়) জমা হয়েছে।', m.rate * array_length(periods, 1), array_length(periods, 1));

  elsif p_kind = 'annual' then
    if exists (
      select 1 from deposits
      where member_id = m.id and kind = 'annual'
        and period = date_trunc('year', pay_date)::date and reversed_at is null
    ) then
      raise exception 'এই বছরের এককালীন জমা আগেই নেওয়া হয়েছে';
    end if;

    insert into deposits (member_id, kind, period, amount, received_on, method, idempotency_key)
    values (m.id, 'annual', date_trunc('year', pay_date)::date, m.rate * 5, pay_date, p_method, p_idempotency_key);

    periods := array[date_trunc('year', pay_date)::date];
    msg := format('আপনার বার্ষিক এককালীন %s টাকা জমা হয়েছে।', m.rate * 5);
  else
    raise exception 'জমার ধরন সঠিক নয়';
  end if;

  insert into messages (member_id, body) values (m.id, msg);

  result := jsonb_build_object(
    'replayed', false,
    'kind', p_kind,
    'periods', to_jsonb(periods),
    'amount', case when p_kind = 'annual' then m.rate * 5 else m.rate * coalesce(array_length(periods, 1), 0) end,
    'message', msg
  );

  if p_idempotency_key is not null then
    insert into deposit_requests (idempotency_key, member_id, kind, months, result)
    values (p_idempotency_key, m.id, p_kind, p_months, result)
    on conflict (idempotency_key) do nothing;
  end if;

  return result;
end;
$$;

-- Public fund total ignores reversed ledger rows.
create or replace function public_stats() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'members', (select count(*) from members where active),
    'savings', (select coalesce(sum(amount), 0) from deposits where reversed_at is null),
    'projects', (select count(*) from projects where published),
    'fund', (select coalesce(sum(case when kind = 'income' then amount else -amount end), 0)
             from ledger where reversed_at is null)
  );
$$;

revoke execute on function record_deposit(uuid, text, int, date, text, uuid) from public, anon;
revoke execute on function preview_deposit(uuid, text, int, date) from public, anon;
revoke execute on function member_finance_summary(uuid) from public, anon;
revoke execute on function admin_member_summaries() from public, anon;
revoke execute on function admin_ledger_totals() from public, anon;
revoke execute on function admin_monthly_collections(int) from public, anon;
revoke execute on function admin_finance_overview() from public, anon;

grant execute on function record_deposit(uuid, text, int, date, text, uuid) to authenticated;
grant execute on function preview_deposit(uuid, text, int, date) to authenticated;
grant execute on function member_finance_summary(uuid) to authenticated;
grant execute on function admin_member_summaries() to authenticated;
grant execute on function admin_ledger_totals() to authenticated;
grant execute on function admin_monthly_collections(int) to authenticated;
grant execute on function admin_finance_overview() to authenticated;
grant execute on function dhaka_today() to anon, authenticated;
grant execute on function dues_end_month() to authenticated;
