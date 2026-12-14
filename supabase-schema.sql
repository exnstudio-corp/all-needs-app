-- =====================================================================
-- ALL NEEDS — Product Management System
-- Supabase schema: tables, RLS, storage buckets (15-bucket rotation)
-- Run this once in the Supabase SQL editor on a fresh project.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- PRICING — one price per model name. Editing a price here updates the
-- price shown on every item that shares that model name automatically.
-- ---------------------------------------------------------------------
create table if not exists pricing (
  id          uuid primary key default gen_random_uuid(),
  model_name  text not null,
  scope       text not null default 'house',
  price       numeric(10,2) not null check (price >= 0),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ITEMS
-- target: which public sections list this item — any of stock/new/misc.
-- images: only ever populated when type = 'phone'. Array of
--   { "url": "...", "bucket": "item-images-3", "path": "...", "size": 18234 }
-- manual_price: used only when no matching row exists in `pricing`.
-- ---------------------------------------------------------------------
create table if not exists items (
  id            uuid primary key default gen_random_uuid(),
  type          text not null constraint items_type_check check (char_length(trim(type)) > 0 and char_length(type) <= 40),
  -- 'announcement' is a reserved type: New-section only, no price, no
  -- stock. stock_count stays 0 for these rows and is ignored by the app.
  model_name    text not null,
  description   text,
  stock_count   integer not null default 0 check (stock_count >= 0),
  target        text[] not null default '{}',
  images        jsonb not null default '[]'::jsonb,
  manual_price  numeric(10,2) check (manual_price is null or manual_price >= 0),
  -- Set whenever stock_count first drops below 5, cleared once restocked to
  -- 5 or more. Drives both the 48-hour Inbox alert window and the
  -- Create Inquiry date filter.
  low_stock_since timestamptz,
  -- Which physical shop this item belongs to. Set from the dashboard
  -- login's JWT — never trusted from the client request body — so each
  -- branch's dashboard only ever manages its own rows. The storefront
  -- merges both branches into one display and flags 'new_station' rows
  -- with a "New Station" badge.
  branch        text not null default 'main' check (branch in ('main', 'new_station', 'left_corner')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists items_model_name_idx on items using gin (to_tsvector('simple', model_name));
create index if not exists items_target_idx on items using gin (target);
create index if not exists items_branch_idx on items (branch);

-- ---------------------------------------------------------------------
-- SUGGESTIONS — submitted from the Misc suggestion box
-- ---------------------------------------------------------------------
create table if not exists suggestions (
  id          uuid primary key default gen_random_uuid(),
  message     text not null,
  contact     text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- BUCKET USAGE — tracks fill level of each of the 15 storage buckets so
-- uploads roll over to the next bucket once one is full/near-full.
-- ---------------------------------------------------------------------
create table if not exists bucket_usage (
  bucket_name  text primary key,
  used_bytes   bigint not null default 0
);

insert into bucket_usage (bucket_name, used_bytes)
select 'item-images-' || gs, 0
from generate_series(1, 15) as gs
on conflict (bucket_name) do nothing;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- All reads/writes go through Netlify Functions using the Supabase
-- service-role key, which bypasses RLS. RLS stays ON with no anon
-- policies, so the tables are unreachable directly from the browser.
-- ---------------------------------------------------------------------
alter table pricing enable row level security;
alter table items enable row level security;
alter table suggestions enable row level security;
alter table bucket_usage enable row level security;

-- ---------------------------------------------------------------------
-- STORAGE — 15 public-read buckets for phone item images.
-- Uploads only ever happen server-side (service role), reads are public
-- so item photos can render on the storefront.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
select 'item-images-' || gs, 'item-images-' || gs, true, 204800 -- 200KB hard cap per file
from generate_series(1, 15) as gs
on conflict (id) do nothing;

-- Public read policy for every item-images-* bucket
do $$
declare
  n int;
begin
  for n in 1..15 loop
    begin
      execute format(
        'create policy "public read item-images-%1$s" on storage.objects
           for select using (bucket_id = ''item-images-%1$s'');',
        n
      );
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Note: no insert/update/delete storage policies are created for anon —
-- uploads are performed by the Netlify function using the service-role
-- key, which bypasses storage RLS entirely.

-- ---------------------------------------------------------------------
-- MIGRATION — run this block if `items` already exists from an earlier
-- deploy and is missing `low_stock_since`. Safe to re-run.
-- ---------------------------------------------------------------------
alter table items add column if not exists low_stock_since timestamptz;

update items
set low_stock_since = now()
where stock_count < 5 and low_stock_since is null;

-- Types used to be restricted to a fixed enum (phone/screen/engine/sub/
-- other). Dashboard now lets merchants add custom types (e.g. "screen
-- protector", "pouch", or anything typed in), so the old enum constraint
-- needs to be replaced with a looser one. Postgres auto-names an
-- unnamed check constraint on `type`; if the line below errors with
-- "constraint does not exist", find the real name via:
--   select conname from pg_constraint where conrelid = 'items'::regclass;
-- and drop that instead.
alter table items drop constraint if exists items_type_check;
alter table items add constraint items_type_check
  check (char_length(trim(type)) > 0 and char_length(type) <= 40);

-- =====================================================================
-- GALLERY — standalone shop photos, uploaded straight from the
-- dashboard. Phone-item photos also surface in the Gallery on the
-- frontend (gallery-list.js merges the two), but this table only
-- holds the standalone entries.
-- =====================================================================
create table if not exists gallery_images (
  id            uuid primary key default gen_random_uuid(),
  model_name    text not null,
  manual_price  numeric(10,2) check (manual_price is null or manual_price >= 0),
  description   text,
  image         jsonb not null, -- { "url", "bucket", "path", "size" } — a single image, not an array
  branch        text not null default 'main' check (branch in ('main', 'new_station', 'left_corner')),
  created_at    timestamptz not null default now()
);

alter table gallery_images enable row level security;

-- ---------------------------------------------------------------------
-- GALLERY BUCKET USAGE — a second, separate rotation pool of 20
-- buckets for gallery photos (distinct from the 15 item-image buckets).
-- ---------------------------------------------------------------------
create table if not exists gallery_bucket_usage (
  bucket_name  text primary key,
  used_bytes   bigint not null default 0
);

insert into gallery_bucket_usage (bucket_name, used_bytes)
select 'gallery-images-' || gs, 0
from generate_series(1, 20) as gs
on conflict (bucket_name) do nothing;

alter table gallery_bucket_usage enable row level security;

-- 20 public-read buckets for gallery photos (500KB cap per file).
insert into storage.buckets (id, name, public, file_size_limit)
select 'gallery-images-' || gs, 'gallery-images-' || gs, true, 512000
from generate_series(1, 20) as gs
on conflict (id) do nothing;

do $$
declare
  n int;
begin
  for n in 1..20 loop
    begin
      execute format(
        'create policy "public read gallery-images-%1$s" on storage.objects
           for select using (bucket_id = ''gallery-images-%1$s'');',
        n
      );
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- =====================================================================
-- STOCK THRESHOLDS — per-model "demand priority" value (dashboard →
-- Sort). Replaces the old fixed low-stock cutoffs everywhere the app
-- decides something is running low: the Inbox alert, Create Inquiry, and
-- the storefront/dashboard "LOW" badge all read from here now, falling
-- back to DEFAULT_LOW_STOCK_THRESHOLD (5, in _thresholds.js) for any
-- model that hasn't had a custom value set.
-- =====================================================================
create table if not exists stock_thresholds (
  model_name  text not null,
  scope       text not null default 'house',
  primary key (scope, model_name),
  threshold   integer not null check (threshold >= 0),
  updated_at  timestamptz not null default now()
);

alter table stock_thresholds enable row level security;

-- =====================================================================
-- MULTI-BRANCH — run this block whenever a new branch is added (it's
-- what widens the branch CHECK constraint each time), or if
-- `items`/`gallery_images` are missing `branch` entirely on an older
-- deploy. Safe to re-run — drops and re-adds the constraint, so it's
-- also how an existing install picks up a newly allowed branch value
-- like 'left_corner'. Every existing row already has a branch; nothing
-- needs backfilling by hand.
-- =====================================================================
alter table items add column if not exists branch text not null default 'main';
alter table items drop constraint if exists items_branch_check;
alter table items add constraint items_branch_check check (branch in ('main', 'new_station', 'left_corner'));
create index if not exists items_branch_idx on items (branch);

alter table gallery_images add column if not exists branch text not null default 'main';
alter table gallery_images drop constraint if exists gallery_images_branch_check;
alter table gallery_images add constraint gallery_images_branch_check check (branch in ('main', 'new_station', 'left_corner'));

-- =====================================================================
-- SIGNUP REQUESTS — submitted from /signup.html, read by the main
-- (admin) dashboard inbox. Kept for 30 days, then deleted by a
-- scheduled job. Contains no password: the admin creates the merchant
-- account and its password after reviewing and confirming payment.
-- =====================================================================
create table if not exists signup_requests (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique,
  data        jsonb not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '30 days')
);
alter table signup_requests enable row level security;
create index if not exists signup_requests_created_idx on signup_requests (created_at);

-- Admin-added item types that appear in the Add Item dropdown for every
-- branch. Only the main (admin) dashboard can add to this table.
create table if not exists custom_types (
  name        text primary key check (char_length(trim(name)) between 1 and 40),
  created_at  timestamptz not null default now()
);
alter table custom_types enable row level security;

-- =====================================================================
-- MERCHANT ACCOUNTS (client accounts created from approved signups).
-- The password is stored only as a scrypt hash. Each merchant's data is
-- scoped by its id, which is used as the `branch` value in items and
-- gallery_images. The three house branches (main, new_station,
-- left_corner) keep working unchanged.
-- =====================================================================
create table if not exists merchants (
  id              text primary key check (id ~ '^m_[a-f0-9]{12}$'),
  first_name      text not null,
  last_name       text not null,
  business_name   text not null,
  business_type   text not null,
  email           text not null,
  whatsapp        text not null,
  plan            text not null default 'basic' check (plan in ('basic', 'premium')),
  billing         text not null default 'monthly' check (billing in ('monthly', 'yearly')),
  status          text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  password_hash   text not null,
  signup_reference text,
  created_at      timestamptz not null default now()
);
alter table merchants enable row level security;

-- Branch values may now be a house branch or a merchant-scoped id.
alter table items drop constraint if exists items_branch_check;
alter table items add constraint items_branch_check
  check (branch ~ '^(main|new_station|left_corner|[mb]_[a-f0-9]{12})$');
alter table gallery_images drop constraint if exists gallery_images_branch_check;
alter table gallery_images add constraint gallery_images_branch_check
  check (branch ~ '^(main|new_station|left_corner|[mb]_[a-f0-9]{12})$');

-- =====================================================================
-- PER-SCOPE PRICING & THRESHOLDS — 'house' for the three house branches
-- (unchanged behaviour), or a client's own id. Safe to re-run on an
-- existing database: every current row becomes 'house'.
-- =====================================================================
alter table pricing add column if not exists scope text not null default 'house';
alter table pricing drop constraint if exists pricing_model_name_key;
alter table pricing drop constraint if exists pricing_scope_model_key;
alter table pricing add constraint pricing_scope_model_key unique (scope, model_name);

alter table stock_thresholds add column if not exists scope text not null default 'house';
alter table stock_thresholds drop constraint if exists stock_thresholds_pkey;
alter table stock_thresholds add constraint stock_thresholds_pkey primary key (scope, model_name);

-- =====================================================================
-- SUBSCRIPTION & SUSPENSION (client accounts)
-- =====================================================================
alter table merchants add column if not exists current_period_end timestamptz;
alter table merchants add column if not exists suspended_at timestamptz;
alter table merchants add column if not exists closed_at timestamptz;
alter table merchants add column if not exists fees_paid_cents integer not null default 0 check (fees_paid_cents >= 0);
alter table merchants add column if not exists last_reminder_period text;
alter table merchants add column if not exists last_expired_notice_period text;
alter table merchants drop constraint if exists merchants_status_check;
alter table merchants add constraint merchants_status_check check (status in ('active', 'suspended', 'closed'));

-- Messages from All Needs to client accounts (renewal reminders, notices,
-- admin messages). Kept one month, then deleted by the daily job.
create table if not exists merchant_messages (
  id           uuid primary key default gen_random_uuid(),
  merchant_id  text not null references merchants(id) on delete cascade,
  kind         text not null check (kind in ('renewal_due', 'expired', 'admin', 'notice')),
  body         text not null check (char_length(body) between 1 and 1000),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '30 days')
);
alter table merchant_messages enable row level security;
create index if not exists merchant_messages_merchant_idx on merchant_messages (merchant_id, created_at);

-- =====================================================================
-- BRANCH ACCOUNTS under a client. One password per branch, shared by all
-- staff who work that branch (stored only as a scrypt hash). Branch data
-- is scoped by the branch id (b_…). Permissions are per branch, per area:
-- 'none' (hidden), 'view' (read-only), 'write' (full).
-- =====================================================================
create table if not exists branches (
  id             text primary key check (id ~ '^b_[a-f0-9]{12}$'),
  merchant_id    text not null references merchants(id) on delete cascade,
  name           text not null unique check (char_length(trim(name)) between 1 and 60),
  password_hash  text not null,
  created_at     timestamptz not null default now()
);
alter table branches enable row level security;

create table if not exists branch_permissions (
  branch_id  text not null references branches(id) on delete cascade,
  area       text not null check (area in ('stock','new','misc','gallery','manage','sort','add','pricing','inbox')),
  level      text not null check (level in ('none','view','write')),
  primary key (branch_id, area)
);
alter table branch_permissions enable row level security;

-- Browser push subscriptions, per branch (every staff member on a branch
-- shares the branch's subscriptions). Endpoints are unique per device.
create table if not exists push_subscriptions (
  endpoint    text primary key,
  branch      text not null,
  subscription jsonb not null,
  created_at  timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
create index if not exists push_subscriptions_branch_idx on push_subscriptions (branch);

-- =====================================================================
-- LOGIN NAMES. Every login needs a name and a password. Names are unique
-- across client usernames, branch names and the house account names
-- (environment variables), compared case-insensitively.
-- =====================================================================
alter table merchants add column if not exists username text;
update merchants set username = id where username is null; -- rename each client in the admin screen
create unique index if not exists merchants_username_lower_key on merchants (lower(username));
create unique index if not exists branches_name_lower_key on branches (lower(name));

-- =====================================================================
-- SALES. One row per confirmed sale. `branch` is the owner of the item
-- sold (the posting login). listed_price is the item's price at the time
-- (null if it had none); unit_price is what was actually charged.
-- =====================================================================
create table if not exists sales (
  id           uuid primary key default gen_random_uuid(),
  branch       text not null,
  sold_by      text not null,
  item_id      uuid,
  model_name   text not null,
  units        integer not null check (units > 0),
  listed_price numeric(10,2),
  unit_price   numeric(10,2) not null check (unit_price >= 0),
  sold_at      timestamptz not null default now()
);
alter table sales enable row level security;
create index if not exists sales_branch_time_idx on sales (branch, sold_at);

-- =====================================================================
-- BULK ROWS. A bulk row is a main category's stock counted without
-- specific models (labelled "Bulk"). Specific models are never merged
-- into it. Safe to re-run.
-- =====================================================================
alter table items add column if not exists is_bulk boolean not null default false;
update items set is_bulk = true where (type, model_name) in (
  ('lcd','LCD'),('big screens','Big screens'),('middle screens','Middle screens'),('small screens','Small screens'),
  ('back cover','Back cover'),('housing','Housing'),('screen protector','Screen protector'),
  ('smartphone batteries','Smartphone batteries'),('c/c','C/C'),('charger','Charger'),('cable','Cable'),
  ('pouch','Pouch'),('speaker','Speaker'),('headset','Headset'),('memory','Memory card'),('glue','Glue'));

-- =====================================================================
-- OFFLINE SALES. The app sends an ID with each sale; a retry with the same
-- ID is recorded once. branch_key is set only for sales that carry an ID.
-- Safe to re-run.
-- =====================================================================
alter table sales add column if not exists client_request_id text;
alter table sales add column if not exists branch_key text;
create unique index if not exists sales_client_request_key
  on sales (branch_key, client_request_id) where client_request_id is not null;
