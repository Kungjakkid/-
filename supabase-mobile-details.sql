insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-manager-pdfs', 'order-manager-pdfs', false, 52428800, array['application/pdf'])
on conflict (id) do update set public=false, file_size_limit=52428800, allowed_mime_types=array['application/pdf'];

create table if not exists public.order_manager_files (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.order_manager_devices(id) on delete cascade,
  filename text not null,
  storage_path text not null unique,
  size_bytes bigint not null default 0,
  download_url text default '',
  url_expires_at timestamptz,
  created_at timestamptz not null default now(),
  delete_after timestamptz not null default (now() + interval '24 hours'),
  unique(device_id, filename)
);

create table if not exists public.order_manager_snapshots (
  device_id uuid primary key references public.order_manager_devices(id) on delete cascade,
  summary jsonb not null default '{}'::jsonb,
  history jsonb not null default '[]'::jsonb,
  costs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.order_manager_files enable row level security;
alter table public.order_manager_snapshots enable row level security;

drop policy if exists "test file read" on public.order_manager_files;
create policy "test file read" on public.order_manager_files for select to anon using (delete_after > now());

drop policy if exists "test snapshot read" on public.order_manager_snapshots;
create policy "test snapshot read" on public.order_manager_snapshots for select to anon using (true);

grant select on public.order_manager_files to anon;
grant select on public.order_manager_snapshots to anon;
