-- 把醬料連上所有用到同名調料文字的菜（醬料分頁的「建立」與「全部連上」）
create or replace function public.link_sauce_to_all(p_sauce uuid, p_item text)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  v_household uuid;
  v_dish uuid;
  v_count integer := 0;
begin
  select household_id into v_household from public.sauces where id = p_sauce;
  if v_household is null then
    raise exception 'sauce_not_found';
  end if;
  for v_dish in
    select d.id from public.dishes d
    where d.household_id = v_household
      and d.deleted_at is null
      and p_item = any (d.seasonings || d.optional_seasonings)
      and not exists (select 1 from public.dish_sauces ds where ds.dish_id = d.id and ds.sauce_id = p_sauce)
  loop
    -- 必備或可加由文字所在的清單決定
    perform public.link_sauce(v_dish, p_sauce, p_item, null);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.link_sauce_to_all(uuid, text) from public, anon;
grant execute on function public.link_sauce_to_all(uuid, text) to authenticated;
