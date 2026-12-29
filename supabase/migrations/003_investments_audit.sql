-- ============================================================================
-- 003_investments_audit.sql
-- Apply after 002_security_access.sql. Safe to re-run.
--
-- M6: investment state transitions in the database
-- M10: consistent audit actor, old+new values, settings/messages coverage,
--      reversible ledger and installment corrections
-- ============================================================================

-- ---------------------------------------------------------------- investments --
create or replace function request_investment(p_amount numeric, p_purpose text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  mid uuid := current_member_id();
  row investments;
begin
  if mid is null then raise exception 'সদস্য পাওয়া যায়নি'; end if;
  if not is_active_member() then
    raise exception 'নিষ্ক্রিয় সদস্য নতুন আবেদন করতে পারবেন না';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'সঠিক টাকার পরিমাণ লিখুন';
  end if;
  if (
    select count(*) from investments where member_id = mid and status = 'pending'
  ) >= 3 then
    raise exception 'একসঙ্গে সর্বোচ্চ ৩টি পর্যালোচনাধীন আবেদন রাখা যায়';
  end if;

  insert into investments (member_id, amount, purpose, status, requested_on)
  values (mid, p_amount, nullif(btrim(coalesce(p_purpose, '')), ''), 'pending', dhaka_today())
  returning * into row;

  return to_jsonb(row);
end;
$$;

create or replace function decide_investment(p_id bigint, p_approve boolean, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  inv investments;
  actor uuid := auth.uid();
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into inv from investments where id = p_id for update;
  if inv.id is null then raise exception 'আবেদন পাওয়া যায়নি'; end if;
  if inv.status <> 'pending' then
    raise exception 'এই আবেদনের সিদ্ধান্ত আগেই নেওয়া হয়েছে';
  end if;

  update investments
    set status = case when p_approve then 'approved' else 'rejected' end,
        approved_on = case when p_approve then dhaka_today() else null end,
        approved_by = case when p_approve then actor else null end,
        note = nullif(btrim(coalesce(p_note, '')), '')
    where id = inv.id
    returning * into inv;

  insert into messages (member_id, body)
  values (
    inv.member_id,
    format(
      'আপনার %s টাকা বিনিয়োগের আবেদন %s।%s',
      inv.amount,
      case when p_approve then 'অনুমোদিত হয়েছে' else 'বাতিল করা হয়েছে' end,
      case when p_approve then ' কিস্তির তালিকা সদস্য প্যানেলে দেখা যাবে।' else '' end
    )
  );

  return to_jsonb(inv);
end;
$$;

create or replace function add_installment(p_investment bigint, p_amount numeric, p_due_on date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  inv investments;
  scheduled numeric;
  row installments;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'কিস্তির সঠিক টাকা লিখুন';
  end if;
  if p_due_on is null then
    raise exception 'কিস্তির তারিখ দিন';
  end if;

  select * into inv from investments where id = p_investment for update;
  if inv.id is null then raise exception 'বিনিয়োগ পাওয়া যায়নি'; end if;
  if inv.status <> 'approved' then
    raise exception 'শুধু অনুমোদিত বিনিয়োগে কিস্তি যোগ করা যায়';
  end if;

  select coalesce(sum(amount), 0) into scheduled
  from installments
  where investment_id = inv.id and cancelled_at is null;

  if scheduled + p_amount > inv.amount then
    raise exception 'কিস্তির যোগফল বিনিয়োগের পরিমাণের বেশি হতে পারবে না';
  end if;

  insert into installments (investment_id, due_on, amount)
  values (inv.id, p_due_on, p_amount)
  returning * into row;

  return to_jsonb(row);
end;
$$;

create or replace function mark_installment_paid(p_id bigint, p_method text default 'নগদ')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row installments;
  inv investments;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into row from installments where id = p_id for update;
  if row.id is null then raise exception 'কিস্তি পাওয়া যায়নি'; end if;
  if row.cancelled_at is not null then raise exception 'এই কিস্তি বাতিল করা হয়েছে'; end if;
  if row.paid_on is not null then raise exception 'এই কিস্তি আগেই পরিশোধিত'; end if;

  select * into inv from investments where id = row.investment_id;
  if inv.status <> 'approved' then
    raise exception 'শুধু চলমান বিনিয়োগের কিস্তি পরিশোধ করা যায়';
  end if;

  update installments
    set paid_on = dhaka_today(),
        method = coalesce(nullif(btrim(p_method), ''), 'নগদ')
    where id = row.id
    returning * into row;

  return to_jsonb(row);
end;
$$;

create or replace function cancel_installment(p_id bigint, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row installments;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into row from installments where id = p_id for update;
  if row.id is null then raise exception 'কিস্তি পাওয়া যায়নি'; end if;
  if row.cancelled_at is not null then raise exception 'এই কিস্তি আগেই বাতিল হয়েছে'; end if;
  if row.paid_on is not null then
    raise exception 'পরিশোধিত কিস্তি মুছে ফেলা যায় না — আগে পরিশোধ বাতিল করুন';
  end if;

  update installments
    set cancelled_at = now(),
        cancelled_by = auth.uid(),
        cancel_reason = nullif(btrim(coalesce(p_reason, '')), '')
    where id = row.id
    returning * into row;

  return to_jsonb(row);
end;
$$;

create or replace function unpay_installment(p_id bigint, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row installments;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into row from installments where id = p_id for update;
  if row.id is null then raise exception 'কিস্তি পাওয়া যায়নি'; end if;
  if row.paid_on is null then raise exception 'এই কিস্তি পরিশোধিত নয়'; end if;

  update installments
    set paid_on = null,
        method = null
    where id = row.id
    returning * into row;

  insert into audit_log (actor, actor_name, action, entity, entity_id, detail)
  values (
    auth.uid(),
    coalesce((select name from members where auth_id = auth.uid()), 'সিস্টেম'),
    'UPDATE',
    'installments',
    row.id::text,
    jsonb_build_object('unpay_reason', p_reason, 'installment', to_jsonb(row))
  );

  return to_jsonb(row);
end;
$$;

create or replace function close_investment(p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  inv investments;
  scheduled numeric;
  unpaid numeric;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into inv from investments where id = p_id for update;
  if inv.id is null then raise exception 'বিনিয়োগ পাওয়া যায়নি'; end if;
  if inv.status <> 'approved' then
    raise exception 'শুধু অনুমোদিত বিনিয়োগ সম্পন্ন করা যায়';
  end if;

  select
    coalesce(sum(amount), 0),
    coalesce(sum(amount) filter (where paid_on is null), 0)
  into scheduled, unpaid
  from installments
  where investment_id = inv.id and cancelled_at is null;

  if scheduled = 0 then
    raise exception 'কিস্তির তালিকা তৈরি না করে বিনিয়োগ সম্পন্ন করা যায় না';
  end if;
  if scheduled <> inv.amount then
    raise exception 'কিস্তির যোগফল বিনিয়োগের পরিমাণের সমান হতে হবে';
  end if;
  if unpaid > 0 then
    raise exception 'সব কিস্তি পরিশোধ না হওয়া পর্যন্ত বিনিয়োগ সম্পন্ন করা যায় না';
  end if;

  update investments set status = 'closed' where id = inv.id returning * into inv;

  insert into messages (member_id, body)
  values (inv.member_id, format('আপনার %s টাকা বিনিয়োগ সম্পন্ন হয়েছে।', inv.amount));

  return to_jsonb(inv);
end;
$$;

create or replace function reverse_ledger_entry(p_id bigint, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row ledger;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select * into row from ledger where id = p_id for update;
  if row.id is null then raise exception 'এন্ট্রি পাওয়া যায়নি'; end if;
  if row.reversed_at is not null then raise exception 'এই এন্ট্রি আগেই বাতিল হয়েছে'; end if;

  update ledger
    set reversed_at = now(),
        reversed_by = auth.uid(),
        reversal_reason = nullif(btrim(coalesce(p_reason, '')), '')
    where id = row.id
    returning * into row;

  return to_jsonb(row);
end;
$$;

create or replace function clear_must_change_password()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update members
    set must_change_password = false,
        updated_at = now()
    where auth_id = auth.uid();
end;
$$;

-- Outstanding = unpaid scheduled installments + unscheduled remainder.
create or replace function admin_investment_totals()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  pending_count int;
  approved_count int;
  approved_amount numeric;
  outstanding numeric;
begin
  if not is_admin() then raise exception 'অনুমতি নেই'; end if;

  select count(*) into pending_count from investments where status = 'pending';
  select count(*), coalesce(sum(amount), 0)
    into approved_count, approved_amount
  from investments where status = 'approved';

  select coalesce(sum(
    greatest(i.amount - coalesce(s.scheduled, 0), 0)
    + coalesce(s.unpaid, 0)
  ), 0)
  into outstanding
  from investments i
  left join lateral (
    select
      coalesce(sum(amount), 0) as scheduled,
      coalesce(sum(amount) filter (where paid_on is null), 0) as unpaid
    from installments
    where investment_id = i.id and cancelled_at is null
  ) s on true
  where i.status = 'approved';

  return jsonb_build_object(
    'pending_count', pending_count,
    'approved_count', approved_count,
    'approved_amount', approved_amount,
    'outstanding', outstanding
  );
end;
$$;

-- ---------------------------------------------------------------- audit --
create or replace function log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  detail jsonb;
  actor uuid := auth.uid();
  actor_name text;
  entity_id text;
begin
  if tg_op = 'DELETE' then
    detail := jsonb_build_object('old', to_jsonb(old));
    entity_id := to_jsonb(old) ->> 'id';
  elsif tg_op = 'UPDATE' then
    detail := jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new));
    entity_id := to_jsonb(new) ->> 'id';
  else
    detail := jsonb_build_object('new', to_jsonb(new));
    entity_id := to_jsonb(new) ->> 'id';
  end if;

  if actor is not null then
    select name into actor_name from members where auth_id = actor;
  end if;

  insert into audit_log (actor, actor_name, action, entity, entity_id, detail)
  values (
    actor,
    coalesce(actor_name, case when actor is null then 'সিস্টেম' else 'অজানা' end),
    tg_op,
    tg_table_name,
    entity_id,
    detail
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'members', 'deposits', 'projects', 'documents', 'announcements',
    'opinions', 'investments', 'installments', 'ledger', 'settings', 'messages'
  ] loop
    execute format('drop trigger if exists audit_%1$s on %1$s', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function log_change()',
      t
    );
  end loop;
end $$;

-- Settings uses `key` rather than `id`; the trigger still records the row.

revoke execute on function request_investment(numeric, text) from public, anon;
revoke execute on function decide_investment(bigint, boolean, text) from public, anon;
revoke execute on function add_installment(bigint, numeric, date) from public, anon;
revoke execute on function mark_installment_paid(bigint, text) from public, anon;
revoke execute on function cancel_installment(bigint, text) from public, anon;
revoke execute on function unpay_installment(bigint, text) from public, anon;
revoke execute on function close_investment(bigint) from public, anon;
revoke execute on function reverse_ledger_entry(bigint, text) from public, anon;
revoke execute on function admin_investment_totals() from public, anon;

grant execute on function request_investment(numeric, text) to authenticated;
grant execute on function decide_investment(bigint, boolean, text) to authenticated;
grant execute on function add_installment(bigint, numeric, date) to authenticated;
grant execute on function mark_installment_paid(bigint, text) to authenticated;
grant execute on function cancel_installment(bigint, text) to authenticated;
grant execute on function unpay_installment(bigint, text) to authenticated;
grant execute on function close_investment(bigint) to authenticated;
grant execute on function reverse_ledger_entry(bigint, text) to authenticated;
grant execute on function admin_investment_totals() to authenticated;
grant execute on function clear_must_change_password() to authenticated;
revoke execute on function clear_must_change_password() from public, anon;

-- Direct client updates of investment status are no longer needed.
revoke update, delete on investments from authenticated;
revoke insert, update, delete on installments from authenticated;
revoke delete on ledger from authenticated;
grant select on investments, installments, ledger to authenticated;
