-- =========================================================
-- FINOLLIS · Esquema de base de datos para Supabase
-- Pegar completo en Supabase → SQL Editor → Run
-- (se puede volver a correr sin perder datos)
-- =========================================================

-- Administradoras: user_id de Supabase Auth + nombre que se muestra en el historial
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name    text not null
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function admin_name() returns text
language sql stable security definer set search_path = public as $$
  select name from admins where user_id = auth.uid();
$$;

-- Colecciones
create table if not exists collections (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text default '',
  cover_url   text default '',
  active      boolean default true,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  updated_by  text
);

-- Productos
create table if not exists products (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  name          text not null,
  category      text not null check (category in ('ropa','accesorios')),
  short_desc    text default '',
  description   text default '',
  price_uy      numeric,
  price_ar      numeric,
  status        text not null default 'disponible' check (status in ('disponible','preventa','oculto')),
  launch_date   text default '',
  images        text[] default '{}',
  collection_id uuid references collections(id) on delete set null,
  sort          int default 0,
  created_at    timestamptz default now(),
  created_by    text,
  updated_at    timestamptz default now(),
  updated_by    text
);

-- Variantes con stock por país
create table if not exists variants (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name       text not null default 'Único',
  stock_uy   int not null default 0 check (stock_uy >= 0),
  stock_ar   int not null default 0 check (stock_ar >= 0),
  sort       int default 0
);

-- Suscripciones
create table if not exists subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null,
  country    text check (country in ('UY','AR')),
  product_id uuid references products(id) on delete set null,
  created_at timestamptz default now()
);

-- Ventas / pedidos. items = [{product_id, variant_id, name, variant, qty, price}]
create table if not exists orders (
  id             uuid primary key default gen_random_uuid(),
  number         serial unique,
  country        text not null check (country in ('UY','AR')),
  items          jsonb not null default '[]',
  total          numeric not null default 0,
  customer_name  text default '',
  customer_phone text default '',
  note           text default '',
  status         text not null default 'pendiente' check (status in ('pendiente','confirmada','cancelada')),
  source         text not null default 'web' check (source in ('web','manual')),
  created_at     timestamptz default now(),
  created_by     text,                  -- vacío = lo generó la web
  updated_at     timestamptz default now(),
  updated_by     text
);

-- Textos y portada editables (clave → valor)
create table if not exists settings (
  key        text primary key,
  value      text default '',
  updated_at timestamptz default now(),
  updated_by text
);

-- Historial de cambios: quién hizo qué y cuándo
create table if not exists activity (
  id         bigserial primary key,
  created_at timestamptz default now(),
  admin_name text,
  action     text not null,
  detail     text default ''
);

-- ---------- Fechas y autor automáticos ----------
create or replace function stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(admin_name(), new.updated_by);
  return new;
end $$;

drop trigger if exists stamp_products on products;
create trigger stamp_products before insert or update on products for each row execute function stamp();
drop trigger if exists stamp_collections on collections;
create trigger stamp_collections before insert or update on collections for each row execute function stamp();
drop trigger if exists stamp_orders on orders;
create trigger stamp_orders before update on orders for each row execute function stamp();
drop trigger if exists stamp_settings on settings;
create trigger stamp_settings before insert or update on settings for each row execute function stamp();

create or replace function log_activity(p_action text, p_detail text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'sin permiso'; end if;
  insert into activity (admin_name, action, detail) values (admin_name(), p_action, p_detail);
end $$;

-- ---------- Pedido desde la web ----------
-- Los precios se toman de la base (no del navegador). Devuelve el número de pedido.
create or replace function create_order(p_country text, p_items jsonb, p_name text, p_phone text)
returns int language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v variants; p products; price numeric; q int;
  lines jsonb := '[]'; tot numeric := 0; num int;
begin
  if p_country not in ('UY','AR') then raise exception 'país inválido'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into v from variants where id = (it->>'variant_id')::uuid;
    select * into p from products where id = v.product_id and status = 'disponible';
    price := case p_country when 'UY' then p.price_uy else p.price_ar end;
    q := least(greatest((it->>'qty')::int, 1), 50);
    if p.id is null or price is null then continue; end if;
    lines := lines || jsonb_build_object('product_id', p.id, 'variant_id', v.id, 'name', p.name,
      'variant', v.name, 'qty', q, 'price', price);
    tot := tot + price * q;
  end loop;
  if jsonb_array_length(lines) = 0 then raise exception 'pedido vacío'; end if;
  insert into orders (country, items, total, customer_name, customer_phone, source)
  values (p_country, lines, tot, left(coalesce(p_name,''), 80), left(coalesce(p_phone,''), 40), 'web')
  returning number into num;
  return num;
end $$;

-- ---------- Confirmar / cancelar venta (ajusta stock) ----------
-- pendiente/cancelada → confirmada: descuenta stock. confirmada → otra: lo devuelve.
create or replace function set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare o orders; it jsonb; sign int;
begin
  if not is_admin() then raise exception 'sin permiso'; end if;
  select * into o from orders where id = p_order for update;
  if o.status = p_status then return; end if;
  sign := case when p_status = 'confirmada' then -1 when o.status = 'confirmada' then 1 else 0 end;
  if sign <> 0 then
    for it in select * from jsonb_array_elements(o.items) loop
      if o.country = 'UY' then
        update variants set stock_uy = stock_uy + sign * (it->>'qty')::int where id = (it->>'variant_id')::uuid;
      else
        update variants set stock_ar = stock_ar + sign * (it->>'qty')::int where id = (it->>'variant_id')::uuid;
      end if;
    end loop;
  end if;
  update orders set status = p_status where id = p_order;
  insert into activity (admin_name, action, detail)
  values (admin_name(), 'Venta ' || p_status, 'Pedido #' || o.number || ' (' || o.country || ')');
end $$;
-- Si no hay stock suficiente, la regla "stock >= 0" hace fallar la confirmación.

-- ---------- Seguridad (RLS) ----------
alter table admins      enable row level security;
alter table collections enable row level security;
alter table products    enable row level security;
alter table variants    enable row level security;
alter table subscribers enable row level security;
alter table orders      enable row level security;
alter table settings    enable row level security;
alter table activity    enable row level security;

do $$
declare t text;
begin
  -- lectura pública
  foreach t in array array['collections','variants','settings'] loop
    execute format('drop policy if exists "leer" on %I', t);
    execute format('create policy "leer" on %I for select using (true)', t);
  end loop;
  -- admins: todo
  foreach t in array array['collections','products','variants','subscribers','orders','settings','activity'] loop
    execute format('drop policy if exists "admin" on %I', t);
    execute format('create policy "admin" on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

drop policy if exists "leer" on products;
create policy "leer" on products for select using (status <> 'oculto');
drop policy if exists "suscribirse" on subscribers;
create policy "suscribirse" on subscribers for insert with check (true);
drop policy if exists "ver admins" on admins;
create policy "ver admins" on admins for select using (is_admin());
-- orders: el público solo crea pedidos a través de create_order()

-- ---------- Fotos (Storage) ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true)
on conflict (id) do nothing;

drop policy if exists "fotos publicas" on storage.objects;
create policy "fotos publicas" on storage.objects for select using (bucket_id = 'fotos');
drop policy if exists "admin sube fotos" on storage.objects;
create policy "admin sube fotos" on storage.objects for insert with check (bucket_id = 'fotos' and is_admin());
drop policy if exists "admin borra fotos" on storage.objects;
create policy "admin borra fotos" on storage.objects for delete using (bucket_id = 'fotos' and is_admin());
