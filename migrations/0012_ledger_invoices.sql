create table if not exists job_profiles (
  id text primary key,
  name text not null,
  kind text not null,
  rate numeric(10, 2) not null,
  billing_to text not null,
  color text not null,
  job_code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists invoices (
  id text primary key,
  idempotency_key text not null unique,
  kind text not null,
  routine_name text not null,
  job_profile_id text not null references job_profiles (id),
  job_profile_name text not null,
  period_start date not null,
  period_end date not null,
  invoice_number text not null,
  invoice_number_locked boolean not null default false,
  billing_to text not null,
  rate numeric(10, 2) not null,
  hours numeric(10, 2) not null,
  amount numeric(12, 2) not null,
  status text not null default 'draft',
  source jsonb not null,
  flags jsonb not null default '{"pending":[],"unlabeled":[]}'::jsonb,
  dispatch_id text,
  pdf_filename text,
  pdf_bytes bytea,
  user_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists invoice_line_items (
  id text primary key,
  invoice_id text not null references invoices (id) on delete cascade,
  line_date date not null,
  hours numeric(10, 2) not null,
  services text not null default '',
  amount numeric(12, 2) not null,
  sort_order integer not null default 0
);

create table if not exists invoice_status_history (
  id text primary key,
  invoice_id text not null references invoices (id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_at timestamptz not null default now(),
  changed_by text not null default ''
);

create index if not exists invoices_period_idx on invoices (period_start, period_end);
create index if not exists invoices_status_idx on invoices (status);
create index if not exists invoices_user_idx on invoices (user_id);
create index if not exists invoices_dispatch_idx on invoices (dispatch_id);
create index if not exists invoice_line_items_invoice_idx on invoice_line_items (invoice_id, sort_order);
create index if not exists invoice_status_history_invoice_idx on invoice_status_history (invoice_id, changed_at);

insert into job_profiles (id, name, kind, rate, billing_to, color, job_code)
values
  ('rb', 'Behavioral Care R.B', 'rb', 20.00, 'Chad/Private', '#823F6D', 'BEHA'),
  ('clinic', 'Clinic Work', 'clinic', 22.00, 'Mariposas Project / M.P Health', '#823F6D', 'CLIN')
on conflict (id) do nothing;
