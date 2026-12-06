-- Funciones para escrituras atómicas de tarjetas (el cliente de Supabase no tiene
-- transacciones de varias sentencias). Todas son security invoker: RLS sigue aplicando.

-- Crea el medio de pago y la tarjeta juntos.
create function public.create_credit_card(
  p_name text,
  p_holder_type text,
  p_holder_name text,
  p_closing_day smallint,
  p_due_day smallint,
  p_agreed_payment_day smallint,
  p_limit_cents bigint,
  p_color text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_method_id uuid;
  v_card_id uuid;
begin
  insert into public.payment_methods (name, type)
    values (p_name, 'credit_card')
    returning id into v_method_id;

  insert into public.credit_cards
    (payment_method_id, holder_type, holder_name, closing_day, due_day, agreed_payment_day, limit_cents, color)
    values
    (v_method_id, p_holder_type, p_holder_name, p_closing_day, p_due_day, p_agreed_payment_day, p_limit_cents, p_color)
    returning id into v_card_id;

  return v_card_id;
end
$$;

-- Guarda una compra con tarjeta y todas sus cuotas. Las cuotas ya vienen calculadas
-- por lib/domain (número, monto, resumen y mes de consumo).
-- Si p_replace_id no es null, reemplaza esa compra (edición): borra la vieja con sus cuotas.
create function public.save_card_purchase(
  p_replace_id uuid,
  p_amount_cents bigint,
  p_date date,
  p_category_id uuid,
  p_payment_method_id uuid,
  p_description text,
  p_first_installment_number smallint,
  p_bill_occurrence_id uuid,
  p_installments jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := jsonb_array_length(p_installments);
begin
  if v_count < 1 then
    raise exception 'La compra necesita al menos una cuota';
  end if;

  if not exists (
    select 1 from public.payment_methods
    where id = p_payment_method_id and type = 'credit_card'
  ) then
    raise exception 'El medio de pago no es una tarjeta de crédito';
  end if;

  if p_replace_id is not null then
    delete from public.transactions where id = p_replace_id and kind = 'expense';
    if not found then
      raise exception 'No se encontró la compra a reemplazar';
    end if;
  end if;

  insert into public.transactions
    (kind, amount_cents, date, category_id, payment_method_id, description,
     installments_count, first_installment_number, bill_occurrence_id)
    values
    ('expense', p_amount_cents, p_date, p_category_id, p_payment_method_id, p_description,
     (p_first_installment_number + v_count - 1)::smallint, p_first_installment_number, p_bill_occurrence_id)
    returning id into v_id;

  insert into public.installments (transaction_id, number, amount_cents, statement_id, consumption_month)
    select v_id, x.number, x.amount_cents, x.statement_id, x.consumption_month
    from jsonb_to_recordset(p_installments)
      as x(number smallint, amount_cents bigint, statement_id uuid, consumption_month date);

  return v_id;
end
$$;

-- Cambia las fechas reales de un resumen y mueve las cuotas que cambian de resumen.
create function public.update_statement_dates(
  p_statement_id uuid,
  p_closing_date date,
  p_due_date date,
  p_moves jsonb -- [{ "installment_id": uuid, "statement_id": uuid }]
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.card_statements
    set closing_date = p_closing_date, due_date = p_due_date, dates_edited = true
    where id = p_statement_id;
  if not found then
    raise exception 'No se encontró el resumen';
  end if;

  update public.installments i
    set statement_id = m.statement_id
    from jsonb_to_recordset(p_moves) as m(installment_id uuid, statement_id uuid)
    where i.id = m.installment_id;
end
$$;

revoke execute on function public.create_credit_card(text, text, text, smallint, smallint, smallint, bigint, text) from public, anon;
revoke execute on function public.save_card_purchase(uuid, bigint, date, uuid, uuid, text, smallint, uuid, jsonb) from public, anon;
revoke execute on function public.update_statement_dates(uuid, date, date, jsonb) from public, anon;
grant execute on function public.create_credit_card(text, text, text, smallint, smallint, smallint, bigint, text) to authenticated;
grant execute on function public.save_card_purchase(uuid, bigint, date, uuid, uuid, text, smallint, uuid, jsonb) to authenticated;
grant execute on function public.update_statement_dates(uuid, date, date, jsonb) to authenticated;

-- Totales por resumen (cuotas, otros cargos y pagos). security_invoker: respeta RLS.
create view public.statement_totals with (security_invoker = true) as
select
  s.id as statement_id,
  s.card_id,
  coalesce((select sum(i.amount_cents) from public.installments i where i.statement_id = s.id), 0)::bigint
    as installments_cents,
  coalesce((select sum(c.amount_cents) from public.statement_charges c where c.statement_id = s.id), 0)::bigint
    as charges_cents,
  coalesce((
    select sum(t.amount_cents) from public.transactions t
    where t.statement_id = s.id and t.kind = 'card_payment'
  ), 0)::bigint as paid_cents
from public.card_statements s;

revoke all on public.statement_totals from anon;
grant select on public.statement_totals to authenticated;
