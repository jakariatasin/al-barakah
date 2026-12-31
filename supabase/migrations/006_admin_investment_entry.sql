-- ============================================================================
-- 006_admin_investment_entry.sql
-- Apply after 005_phone_login_approval.sql. Safe to re-run.
-- Purely additive: no drops of existing objects, no data changes, no destructive DDL.
--
-- Lets an admin record an already-approved investment without a member request.
-- Approval side effects match decide_investment: approved status, Dhaka dates,
-- member message, and the existing investments/installments audit triggers.
-- decide_investment does not write ledger rows; this function does not either.
-- ============================================================================

create table if not exists investment_requests (
  idempotency_key uuid primary key,
  member_id uuid not null references members on delete cascade,
  result jsonb not null,
  created_at timestamptz not null default now()
);

alter table investment_requests enable row level security;

revoke all on table investment_requests from public, anon, authenticated;

create or replace function admin_record_investment(
  p_member uuid,
  p_amount numeric,
  p_purpose text,
  p_date date default null,
  p_note text default null,
  p_installment_count int default null,
  p_first_due_on date default null,
  p_idempotency_key uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  m members;
  inv investments;
  actor uuid := auth.uid();
  invest_on date;
  purpose text;
  note text;
  existing jsonb;
  result jsonb;
  total_paisa bigint;
  base_paisa bigint;
  part numeric;
  i int;
  due date;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
    select r.result into existing
    from investment_requests r
    where r.idempotency_key = p_idempotency_key;
    if existing is not null then
      return existing || jsonb_build_object('replayed', true);
    end if;
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'সঠিক টাকার পরিমাণ লিখুন';
  end if;

  select * into m from members where id = p_member for update;
  if m.id is null then raise exception 'সদস্য পাওয়া যায়নি'; end if;
  if not m.active then raise exception 'সদস্যটি নিষ্ক্রিয় অবস্থায় আছে'; end if;

  invest_on := coalesce(p_date, dhaka_today());
  purpose := nullif(btrim(coalesce(p_purpose, '')), '');
  note := nullif(btrim(coalesce(p_note, '')), '');

  if purpose is not null and char_length(purpose) > 200 then
    raise exception 'উদ্দেশ্য ২০০ অক্ষরের বেশি হতে পারবে না';
  end if;
  if note is not null and char_length(note) > 500 then
    raise exception 'নোট ৫০০ অক্ষরের বেশি হতে পারবে না';
  end if;

  if p_installment_count is not null then
    if p_installment_count < 1 or p_installment_count > 60 then
      raise exception 'কিস্তির সংখ্যা ১ থেকে ৬০ হতে হবে';
    end if;
    if p_first_due_on is null then
      raise exception 'প্রথম কিস্তির তারিখ দিন';
    end if;
    total_paisa := round(p_amount * 100)::bigint;
    base_paisa := total_paisa / p_installment_count;
    if base_paisa < 1 then
      raise exception 'প্রতিটি কিস্তিতে অন্তত ১ পয়সা থাকতে হবে';
    end if;
  elsif p_first_due_on is not null then
    raise exception 'কিস্তির সংখ্যা দিন, অথবা কিস্তি পরে যোগ করুন';
  end if;

  insert into investments (
    member_id, amount, purpose, status, requested_on, approved_on, approved_by, note
  ) values (
    m.id, round(p_amount, 2), purpose, 'approved', invest_on, invest_on, actor, note
  )
  returning * into inv;

  if p_installment_count is not null then
    for i in 0 .. p_installment_count - 1 loop
      if i = p_installment_count - 1 then
        part := (total_paisa - base_paisa * (p_installment_count - 1)) / 100.0;
      else
        part := base_paisa / 100.0;
      end if;
      due := (p_first_due_on + make_interval(months => i))::date;
      insert into installments (investment_id, due_on, amount)
      values (inv.id, due, part);
    end loop;
  end if;

  insert into messages (member_id, body)
  values (
    inv.member_id,
    format(
      'আপনার %s টাকা বিনিয়োগের আবেদন অনুমোদিত হয়েছে। কিস্তির তালিকা সদস্য প্যানেলে দেখা যাবে।',
      inv.amount
    )
  );

  result := jsonb_build_object(
    'replayed', false,
    'investment', to_jsonb(inv),
    'installment_count', coalesce(p_installment_count, 0)
  );

  if p_idempotency_key is not null then
    insert into investment_requests (idempotency_key, member_id, result)
    values (p_idempotency_key, m.id, result);
  end if;

  return result;
end;
$$;

revoke execute on function admin_record_investment(uuid, numeric, text, date, text, int, date, uuid) from public, anon;
grant execute on function admin_record_investment(uuid, numeric, text, date, text, int, date, uuid) to authenticated;
