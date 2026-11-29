-- =============================================================================
-- OFFCUT NAIROBI — PRODUCTION SUPABASE SCHEMA & ROW-LEVEL SECURITY (RLS)
-- Run this once inside Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Products Table
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price integer not null check (price >= 100),
  category text not null default 'Tees',
  color text not null default 'Black',
  seller text not null default 'Offcut Nairobi',
  sizes text[] not null default array['S','M','L','XL'],
  stock integer not null default 1 check (stock >= 0),
  description text default '',
  image_url text not null,
  back_image_url text,
  created_at timestamptz not null default now()
);

-- 2. Orders Table (M-Pesa STK Push + Receipts)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  checkout_request_id text unique,
  receipt text,
  buyer_email text default '',
  phone text not null,
  location text default 'Nairobi CBD',
  delivery text not null default 'CBD Pickup (Free)',
  items jsonb not null default '[]'::jsonb,
  total integer not null check (total > 0),
  status text not null default 'Pending' check (status in ('Pending', 'Paid', 'Packed', 'Dispatched', 'Failed')),
  created_at timestamptz not null default now()
);

-- 3. Enable Row-Level Security
alter table public.products enable row level security;
alter table public.orders enable row level security;

-- Helper function: checks if the signed-in JWT email is the verified Store Owner
create or replace function public.is_store_seller()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'joshuakipkirui04@gmail.com';
$$;

-- PRODUCTS POLICIES: Everyone can view products; ONLY verified seller can insert/update/delete
drop policy if exists "Public can read products" on public.products;
create policy "Public can read products"
  on public.products for select
  using (true);

drop policy if exists "Seller can insert products" on public.products;
create policy "Seller can insert products"
  on public.products for insert
  with check (public.is_store_seller());

drop policy if exists "Seller can update products" on public.products;
create policy "Seller can update products"
  on public.products for update
  using (public.is_store_seller());

drop policy if exists "Seller can delete products" on public.products;
create policy "Seller can delete products"
  on public.products for delete
  using (public.is_store_seller());

-- ORDERS POLICIES: Seller can read/update all orders; buyers can read only their own orders
drop policy if exists "Seller or buyer can read orders" on public.orders;
create policy "Seller or buyer can read orders"
  on public.orders for select
  using (
    public.is_store_seller()
    or lower(buyer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "Seller can update order status" on public.orders;
create policy "Seller can update order status"
  on public.orders for update
  using (public.is_store_seller());

drop policy if exists "Anyone can place orders" on public.orders;
create policy "Anyone can place orders"
  on public.orders for insert
  with check (status = 'Pending');

-- 4. Public Storage Bucket for Compressed Garment Photos
insert into storage.buckets (id, name, public)
values ('garments', 'garments', true)
on conflict (id) do nothing;

drop policy if exists "Public can view garment photos" on storage.objects;
create policy "Public can view garment photos"
  on storage.objects for select
  using (bucket_id = 'garments');

drop policy if exists "Seller can upload garment photos" on storage.objects;
create policy "Seller can upload garment photos"
  on storage.objects for insert
  with check (bucket_id = 'garments' and public.is_store_seller());

drop policy if exists "Seller can delete garment photos" on storage.objects;
create policy "Seller can delete garment photos"
  on storage.objects for delete
  using (bucket_id = 'garments' and public.is_store_seller());

-- 5. Seed initial starter products (optional — remove if uploading fresh stock)
insert into public.products (name, price, category, color, seller, sizes, stock, description, image_url, back_image_url)
values
  ('Heavy Blank Tee — Washed Black', 2800, 'Tees', 'Black', 'Offcut Nairobi', array['S','M','L','XL'], 8, '300gsm garment-dyed cotton jersey with dropped shoulders and back graphic print.', '/images/tee-black-front.png', '/images/tee-black-back.png'),
  ('Arch Heavyweight Hoodie', 5500, 'Hoodies', 'Charcoal', 'Offcut Nairobi', array['M','L','XL'], 5, '480gsm brushed fleece pullover hoodie in charcoal grey with back arch emblem.', '/images/hoodie-charcoal-front.png', '/images/hoodie-charcoal-back.png'),
  ('Leather-Sleeve Varsity Jacket', 12500, 'Jackets', 'Black', 'Offcut Nairobi', array['M','L'], 3, 'Heavy melton wool body paired with cream pebbled sleeves and embroidered back crest.', '/images/varsity-front.png', '/images/varsity-back.png'),
  ('Boxy Blank Tee — Sand', 2600, 'Tees', 'Sand', 'Offcut Nairobi', array['S','M','L','XL'], 11, 'Crisp heavyweight cotton tee in warm sand cut in a relaxed boxy silhouette.', '/images/tee-sand-front.png', null),
  ('Crimson Paneled Track Jacket', 6800, 'Jackets', 'Crimson', 'Offcut Nairobi', array['S','M','L'], 4, 'Water-repellent crinkle nylon track jacket with deep crimson panels and zip pockets.', '/images/track-crimson-front.png', null),
  ('Washed Olive Utility Jacket', 7200, 'Jackets', 'Olive', 'Offcut Nairobi', array['M','L','XL'], 6, 'Heavy cotton duck canvas chore jacket in washed olive with four utility pockets.', '/images/utility-olive-front.png', null);

-- Allow buyers (guest or logged-in) to submit orders at checkout
grant insert on public.orders to anon, authenticated;
drop policy if exists "Anyone can place an order" on public.orders;
create policy "Anyone can place an order"
  on public.orders for insert
  to anon, authenticated
  with check (true);
