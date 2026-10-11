-- 醬料分頁：建立不連結菜的醬料、複製版本時不改任何菜的連結

-- 建立醬料與「通用版」（設為預設），不連結任何菜；同名時丟 sauce_exists
create or replace function public.create_household_sauce(
  p_household uuid,
  p_name text,
  p_ingredients text[],
  p_optional_ingredients text[],
  p_seasonings text[],
  p_optional_seasonings text[]
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_sauce uuid := gen_random_uuid();
  v_version uuid := gen_random_uuid();
begin
  if exists (
    select 1 from public.sauces
    where household_id = p_household and lower(btrim(name)) = lower(btrim(p_name))
  ) then
    raise exception 'sauce_exists';
  end if;
  -- 是否為家庭成員由 sauces 的 RLS with check 判斷
  insert into public.sauces (id, household_id, name, default_version_id)
  values (v_sauce, p_household, btrim(p_name), v_version);
  insert into public.sauce_versions
    (id, sauce_id, label, ingredients, optional_ingredients, seasonings, optional_seasonings)
  values (
    v_version, v_sauce, '通用版',
    coalesce(p_ingredients, '{}'), coalesce(p_optional_ingredients, '{}'),
    coalesce(p_seasonings, '{}'), coalesce(p_optional_seasonings, '{}')
  );
  return v_sauce;
end;
$$;

-- 建立醬料並連到這道菜（行為不變，改為共用 create_household_sauce）
create or replace function public.create_sauce(
  p_dish uuid,
  p_name text,
  p_ingredients text[],
  p_optional_ingredients text[],
  p_seasonings text[],
  p_optional_seasonings text[],
  p_replace text default null,
  p_required boolean default true
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_household uuid;
  v_sauce uuid;
begin
  select household_id into v_household from public.dishes where id = p_dish and deleted_at is null;
  if v_household is null then
    raise exception 'dish_not_found';
  end if;
  v_sauce := public.create_household_sauce(
    v_household, p_name, p_ingredients, p_optional_ingredients, p_seasonings, p_optional_seasonings
  );
  perform public.link_sauce(p_dish, v_sauce, p_replace, p_required);
  return v_sauce;
end;
$$;

-- 從醬料分頁複製版本：只複製，不改任何菜的連結
create or replace function public.copy_sauce_version(p_source uuid, p_label text)
returns uuid
language sql security invoker set search_path = ''
as $$
  select public.create_sauce_version(null, p_source, p_label);
$$;

revoke execute on function
  public.create_household_sauce(uuid, text, text[], text[], text[], text[]),
  public.copy_sauce_version(uuid, text)
from public, anon;
grant execute on function
  public.create_household_sauce(uuid, text, text[], text[], text[], text[]),
  public.copy_sauce_version(uuid, text)
to authenticated;
