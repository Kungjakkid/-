create extension if not exists pgcrypto;

create table if not exists public.order_manager_devices (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Order Manager Mac',
  key_hash text not null unique,
  last_seen_at timestamptz,
  status_detail text default 'กำลังเชื่อมต่อ',
  created_at timestamptz not null default now()
);

create table if not exists public.order_manager_commands (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.order_manager_devices(id) on delete cascade,
  action text not null check (action in ('all-platforms','shopee','lazada','tiktok')),
  mode text not null default 'normal' check (mode in ('normal','all')),
  status text not null default 'queued' check (status in ('queued','running','completed','failed')),
  message text default '',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

alter table public.order_manager_devices enable row level security;
alter table public.order_manager_commands enable row level security;

create or replace function public.order_manager_key_hash()
returns text language sql stable as $$
  select encode(extensions.digest(coalesce(current_setting('request.headers', true)::json->>'x-order-manager-key',''), 'sha256'), 'hex')
$$;

create or replace function public.register_order_manager_device(device_name text, device_key text)
returns uuid language plpgsql security definer set search_path=public as $$
declare result uuid;
begin
  insert into order_manager_devices(name,key_hash,last_seen_at)
  values(coalesce(nullif(device_name,''),'Order Manager Mac'),encode(extensions.digest(device_key,'sha256'),'hex'),now())
  on conflict(key_hash) do update set name=excluded.name,last_seen_at=now()
  returning id into result;
  return result;
end $$;

create or replace function public.queue_order_manager_command(requested_action text, requested_mode text default 'normal')
returns uuid language plpgsql security definer set search_path=public as $$
declare target uuid; result uuid;
begin
  select id into target from order_manager_devices where key_hash=order_manager_key_hash() limit 1;
  if target is null then raise exception 'invalid pairing key'; end if;
  insert into order_manager_commands(device_id,action,mode) values(target,requested_action,requested_mode) returning id into result;
  return result;
end $$;

drop policy if exists "paired device read" on public.order_manager_devices;
create policy "paired device read" on public.order_manager_devices for select using(key_hash=order_manager_key_hash());
drop policy if exists "paired command access" on public.order_manager_commands;
create policy "paired command access" on public.order_manager_commands for all
using(device_id in(select id from public.order_manager_devices where key_hash=order_manager_key_hash()))
with check(device_id in(select id from public.order_manager_devices where key_hash=order_manager_key_hash()));

grant select,update on public.order_manager_devices to anon;
grant select,update on public.order_manager_commands to anon;
grant execute on function public.register_order_manager_device(text,text) to anon;
grant execute on function public.queue_order_manager_command(text,text) to anon;
