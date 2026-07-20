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

grant execute on function public.register_order_manager_device(text,text) to anon;
