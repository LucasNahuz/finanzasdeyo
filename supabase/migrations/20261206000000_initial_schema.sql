-- Esquema inicial de Finanzas de yo.
-- Convenciones:
--   * Montos en centavos (bigint). Fechas de negocio como date.
--   * Todas las tablas llevan user_id y RLS con user_id = auth.uid().
--   * Los "mes" (period, consumption_month, anchor_month) son el día 1 de ese mes.

-- ---------------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text not null default 'circle-ellipsis',
  color text not null default 'slate',
  kind text not null default 'expense' check (kind in ('expense', 'income')),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index categories_user_kind_name_key
  on public.categories (user_id, kind, lower(btrim(name)));

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  type text not null check (type in ('cash', 'bank', 'wallet', 'credit_card')),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_methods_user_idx on public.payment_methods (user_id);

-- ---------------------------------------------------------------------------
-- Tarjetas de crédito y resúmenes
-- ---------------------------------------------------------------------------

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  payment_method_id uuid not null unique references public.payment_methods (id) on delete cascade,
  holder_type text not null default 'own' check (holder_type in ('own', 'third_party')),
  holder_name text,
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  agreed_payment_day smallint check (agreed_payment_day between 1 and 31),
  limit_cents bigint check (limit_cents > 0),
  color text not null default 'slate',
  created_at timestamptz not null default now(),
  check (holder_type = 'own' or char_length(btrim(coalesce(holder_name, ''))) > 0)
);
create index credit_cards_user_idx on public.credit_cards (user_id);

create table public.card_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references public.credit_cards (id) on delete cascade,
  period date not null check (extract(day from period) = 1), -- mes del cierre
  closing_date date not null,
  due_date date not null,
  dates_edited boolean not null default false,
  created_at timestamptz not null default now(),
  unique (card_id, period),
  check (due_date > closing_date)
);
create index card_statements_user_due_idx on public.card_statements (user_id, due_date);
create index card_statements_card_closing_idx on public.card_statements (card_id, closing_date);

create table public.statement_charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  statement_id uuid not null references public.card_statements (id) on delete cascade,
  kind text not null check (kind in ('interest', 'tax', 'stamp', 'fee', 'other')),
  description text,
  amount_cents bigint not null check (amount_cents <> 0), -- negativo = bonificación
  created_at timestamptz not null default now()
);
create index statement_charges_statement_idx on public.statement_charges (statement_id);
create index statement_charges_user_idx on public.statement_charges (user_id);

-- ---------------------------------------------------------------------------
-- Gastos fijos y alquiler
-- ---------------------------------------------------------------------------

create table public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  category_id uuid not null references public.categories (id),
  estimated_cents bigint not null check (estimated_cents > 0),
  due_day smallint not null check (due_day between 1 and 31),
  frequency text not null default 'monthly' check (frequency in ('monthly', 'bimonthly', 'yearly')),
  anchor_month date not null check (extract(day from anchor_month) = 1), -- primer mes en que vence
  payment_method_id uuid references public.payment_methods (id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index recurring_bills_user_idx on public.recurring_bills (user_id);

create table public.bill_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null references public.recurring_bills (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  due_date date not null,
  estimated_cents bigint not null check (estimated_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'skipped')),
  created_at timestamptz not null default now(),
  unique (bill_id, period)
);
create index bill_occurrences_user_due_idx on public.bill_occurrences (user_id, due_date);

create table public.rent_contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null unique references public.recurring_bills (id) on delete cascade,
  start_date date not null,
  duration_months smallint not null check (duration_months > 0),
  adjust_every_months smallint not null check (adjust_every_months > 0),
  index_name text,
  next_adjustment_date date,
  created_at timestamptz not null default now()
);
create index rent_contracts_user_idx on public.rent_contracts (user_id);

create table public.rent_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contract_id uuid not null references public.rent_contracts (id) on delete cascade,
  effective_date date not null,
  previous_cents bigint not null check (previous_cents > 0),
  new_cents bigint not null check (new_cents > 0),
  created_at timestamptz not null default now()
);
create index rent_adjustments_contract_idx on public.rent_adjustments (contract_id, effective_date);
create index rent_adjustments_user_idx on public.rent_adjustments (user_id);

-- ---------------------------------------------------------------------------
-- Deudas, ingresos, presupuestos y metas
-- ---------------------------------------------------------------------------

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('loan', 'personal')),
  counterparty text not null check (char_length(btrim(counterparty)) between 1 and 60),
  total_cents bigint check (total_cents > 0),
  installment_cents bigint check (installment_cents > 0),
  installments_count smallint check (installments_count > 0),
  installments_paid smallint not null default 0 check (installments_paid >= 0),
  due_day smallint check (due_day between 1 and 31),
  start_date date,
  notes text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'loan' or (installment_cents is not null and installments_count is not null and due_day is not null)),
  check (kind <> 'personal' or total_cents is not null),
  check (installments_count is null or installments_paid <= installments_count)
);
create index debts_user_idx on public.debts (user_id);

create table public.income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('salary', 'aguinaldo', 'extra')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  amount_cents bigint check (amount_cents > 0), -- null en aguinaldo = 50% del sueldo
  pay_day smallint check (pay_day between 1 and 31),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind = 'aguinaldo' or amount_cents is not null)
);
create index income_sources_user_idx on public.income_sources (user_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null unique references public.categories (id) on delete cascade,
  monthly_cents bigint not null check (monthly_cents > 0),
  created_at timestamptz not null default now()
);
create index budgets_user_idx on public.budgets (user_id);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  target_cents bigint not null check (target_cents > 0),
  target_date date,
  monthly_contribution_cents bigint not null default 0 check (monthly_contribution_cents >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id);

-- ---------------------------------------------------------------------------
-- Movimientos: el único libro de plata que entra o sale
-- ---------------------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'expense', 'income', 'card_payment', 'debt_payment', 'savings_deposit', 'savings_withdrawal'
  )),
  amount_cents bigint not null check (amount_cents > 0),
  date date not null,
  category_id uuid references public.categories (id),
  payment_method_id uuid references public.payment_methods (id),
  description text check (description is null or char_length(description) <= 140),
  -- Compras con tarjeta: datos del plan de cuotas (el detalle vive en installments).
  installments_count smallint check (installments_count > 0),
  first_installment_number smallint check (first_installment_number > 0),
  -- A qué se vincula el movimiento, según su tipo.
  statement_id uuid references public.card_statements (id),        -- card_payment
  bill_occurrence_id uuid references public.bill_occurrences (id) on delete set null, -- expense de un fijo
  debt_id uuid references public.debts (id),                       -- debt_payment
  savings_goal_id uuid references public.savings_goals (id),       -- savings_*
  income_source_id uuid references public.income_sources (id) on delete set null, -- income
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'expense' or category_id is not null),
  check (kind <> 'card_payment' or statement_id is not null),
  check (kind <> 'debt_payment' or debt_id is not null),
  check (kind not in ('savings_deposit', 'savings_withdrawal') or savings_goal_id is not null)
);
create index transactions_user_date_idx on public.transactions (user_id, date desc, created_at desc);
create index transactions_user_category_idx on public.transactions (user_id, category_id, date);
create index transactions_statement_idx on public.transactions (statement_id) where statement_id is not null;
create index transactions_debt_idx on public.transactions (debt_id) where debt_id is not null;
create index transactions_goal_idx on public.transactions (savings_goal_id) where savings_goal_id is not null;
create unique index transactions_bill_occurrence_key
  on public.transactions (bill_occurrence_id) where bill_occurrence_id is not null;

create table public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  number smallint not null check (number > 0),
  amount_cents bigint not null check (amount_cents > 0),
  statement_id uuid not null references public.card_statements (id),
  consumption_month date not null check (extract(day from consumption_month) = 1),
  created_at timestamptz not null default now(),
  unique (transaction_id, number)
);
create index installments_statement_idx on public.installments (statement_id);
create index installments_user_consumption_idx on public.installments (user_id, consumption_month);

-- ---------------------------------------------------------------------------
-- Notificaciones y ajustes
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, key)
);

create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  last_payment_method_id uuid references public.payment_methods (id) on delete set null,
  onboarding_completed_at timestamptz,
  notification_prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Seguridad: RLS en todas las tablas, sin excepción
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'payment_methods', 'credit_cards', 'card_statements', 'statement_charges',
    'recurring_bills', 'bill_occurrences', 'rent_contracts', 'rent_adjustments', 'debts',
    'income_sources', 'budgets', 'savings_goals', 'transactions', 'installments',
    'push_subscriptions', 'notification_log', 'user_settings'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)',
      t || '_owner', t
    );
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- Crea los datos mínimos del usuario (ajustes, categorías y "Efectivo") si no existen.
-- Es idempotente: se puede llamar en cada carga.
create function public.bootstrap_user() returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'No autenticado';
  end if;

  insert into public.user_settings (user_id) values (uid) on conflict do nothing;

  if not exists (select 1 from public.categories where user_id = uid) then
    insert into public.categories (user_id, name, icon, color, kind, sort_order) values
      (uid, 'Alquiler', 'house', 'indigo', 'expense', 1),
      (uid, 'Expensas', 'building', 'slate', 'expense', 2),
      (uid, 'Luz', 'lightbulb', 'yellow', 'expense', 3),
      (uid, 'Gas', 'flame', 'orange', 'expense', 4),
      (uid, 'Agua', 'droplet', 'sky', 'expense', 5),
      (uid, 'Internet', 'wifi', 'blue', 'expense', 6),
      (uid, 'Celular', 'smartphone', 'violet', 'expense', 7),
      (uid, 'Súper', 'shopping-cart', 'green', 'expense', 8),
      (uid, 'Comida y delivery', 'utensils', 'red', 'expense', 9),
      (uid, 'Transporte', 'bus', 'cyan', 'expense', 10),
      (uid, 'Salud', 'heart-pulse', 'rose', 'expense', 11),
      (uid, 'Farmacia', 'pill', 'teal', 'expense', 12),
      (uid, 'Hogar', 'sofa', 'amber', 'expense', 13),
      (uid, 'Ropa', 'shirt', 'pink', 'expense', 14),
      (uid, 'Salidas', 'beer', 'fuchsia', 'expense', 15),
      (uid, 'Suscripciones', 'tv', 'purple', 'expense', 16),
      (uid, 'Educación', 'graduation-cap', 'emerald', 'expense', 17),
      (uid, 'Regalos', 'gift', 'lime', 'expense', 18),
      (uid, 'Mascotas', 'paw-print', 'orange', 'expense', 19),
      (uid, 'Cargos de tarjeta', 'receipt', 'slate', 'expense', 20),
      (uid, 'Otros', 'circle-ellipsis', 'slate', 'expense', 21),
      (uid, 'Sueldo', 'briefcase', 'green', 'income', 1),
      (uid, 'Aguinaldo', 'sparkles', 'emerald', 'income', 2),
      (uid, 'Otros ingresos', 'circle-plus', 'teal', 'income', 3);
  end if;

  if not exists (select 1 from public.payment_methods where user_id = uid) then
    insert into public.payment_methods (user_id, name, type) values (uid, 'Efectivo', 'cash');
  end if;
end
$$;

-- Borra TODOS los datos del usuario (no la cuenta). Para limpiar los datos de ejemplo.
create function public.reset_user_data() returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'No autenticado';
  end if;

  delete from public.installments where user_id = uid;
  delete from public.transactions where user_id = uid;
  delete from public.statement_charges where user_id = uid;
  delete from public.card_statements where user_id = uid;
  delete from public.rent_adjustments where user_id = uid;
  delete from public.rent_contracts where user_id = uid;
  delete from public.bill_occurrences where user_id = uid;
  delete from public.recurring_bills where user_id = uid;
  delete from public.budgets where user_id = uid;
  delete from public.savings_goals where user_id = uid;
  delete from public.debts where user_id = uid;
  delete from public.income_sources where user_id = uid;
  delete from public.notification_log where user_id = uid;
  delete from public.user_settings where user_id = uid;
  delete from public.credit_cards where user_id = uid;
  delete from public.payment_methods where user_id = uid;
  delete from public.categories where user_id = uid;
end
$$;

revoke execute on function public.bootstrap_user() from public, anon;
revoke execute on function public.reset_user_data() from public, anon;
grant execute on function public.bootstrap_user() to authenticated;
grant execute on function public.reset_user_data() to authenticated;
