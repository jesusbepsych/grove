create table if not exists crypto_watchlist (
  user_id text not null,
  coin_id text not null,
  symbol text not null,
  name text not null,
  icon_url text not null default '',
  sort_order integer not null default 0,
  pinned_home boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, coin_id)
);

create index if not exists crypto_watchlist_user_sort_idx
  on crypto_watchlist (user_id, sort_order, coin_id);

create index if not exists crypto_watchlist_user_home_idx
  on crypto_watchlist (user_id, pinned_home, sort_order);
