-- El cron diario lee con la service_role (sin RLS) y filtra por usuario a mano,
-- así que la vista de totales también tiene que exponer de quién es cada resumen.
-- (create or replace permite agregar columnas al final.)
create or replace view public.statement_totals with (security_invoker = true) as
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
  ), 0)::bigint as paid_cents,
  s.user_id
from public.card_statements s;
