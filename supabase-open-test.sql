drop policy if exists "paired device read" on public.order_manager_devices;
drop policy if exists "paired command access" on public.order_manager_commands;
drop policy if exists "test device read" on public.order_manager_devices;
drop policy if exists "test device update" on public.order_manager_devices;
drop policy if exists "test command read" on public.order_manager_commands;
drop policy if exists "test command update" on public.order_manager_commands;

create policy "test device read" on public.order_manager_devices
for select to anon using (true);

create policy "test device update" on public.order_manager_devices
for update to anon using (true) with check (true);

create policy "test command read" on public.order_manager_commands
for select to anon using (true);

create policy "test command update" on public.order_manager_commands
for update to anon using (true) with check (true);

create or replace function public.queue_order_manager_command(requested_action text, requested_mode text default 'normal')
returns uuid language plpgsql security definer set search_path=public as $$
declare target uuid; result uuid;
begin
  select id into target from order_manager_devices order by last_seen_at desc nulls last limit 1;
  if target is null then raise exception 'Mac is not registered'; end if;
  insert into order_manager_commands(device_id,action,mode)
  values(target,requested_action,requested_mode)
  returning id into result;
  return result;
end $$;

grant execute on function public.queue_order_manager_command(text,text) to anon;
