-- 醬料：家庭共用、有多個版本，菜的一項調料可以連結到某份醬料的某個版本

-- ============ 資料表 ============

create table public.sauces (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  -- 與 sauce_versions 互相參照，建立醬料時在同一個交易中才補齊，所以延後檢查
  default_version_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index sauces_household_name_idx on public.sauces (household_id, lower(btrim(name)));

create table public.sauce_versions (
  id uuid primary key default gen_random_uuid(),
  sauce_id uuid not null references public.sauces (id) on delete cascade,
  label text not null check (length(btrim(label)) > 0),
  ingredients text[] not null default '{}',
  optional_ingredients text[] not null default '{}',
  seasonings text[] not null default '{}',
  optional_seasonings text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  unique (sauce_id, label),
  -- 給 dish_sauces 的複合外鍵，保證連結的版本屬於那份醬料
  unique (id, sauce_id)
);

alter table public.sauces
  add constraint sauces_default_version_fk
  foreign key (default_version_id) references public.sauce_versions (id)
  deferrable initially deferred;

create table public.dish_sauces (
  dish_id uuid not null references public.dishes (id) on delete cascade,
  sauce_id uuid not null references public.sauces (id) on delete cascade,
  version_id uuid not null,
  -- 在這道菜中是必備還是可加調料
  required boolean not null,
  -- 類別：這道菜需要的調料（例如沙拉醬）；與醬料同名表示就是醬料本身
  item_name text not null check (length(btrim(item_name)) > 0),
  created_at timestamptz not null default now(),
  primary key (dish_id, sauce_id),
  foreign key (version_id, sauce_id) references public.sauce_versions (id, sauce_id)
);
create index dish_sauces_sauce_idx on public.dish_sauces (sauce_id);

create trigger sauces_updated_at before update on public.sauces
  for each row execute function public.set_updated_at();

-- ============ RLS ============

alter table public.sauces enable row level security;
alter table public.sauce_versions enable row level security;
alter table public.dish_sauces enable row level security;

create policy "members manage sauces" on public.sauces
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage sauce versions" on public.sauce_versions
  for all to authenticated
  using (exists (
    select 1 from public.sauces s
    where s.id = sauce_id and public.is_household_member(s.household_id)
  ))
  with check (exists (
    select 1 from public.sauces s
    where s.id = sauce_id and public.is_household_member(s.household_id)
  ));

create policy "members manage dish sauces" on public.dish_sauces
  for all to authenticated
  using (exists (
    select 1 from public.dishes d
    where d.id = dish_id and public.is_household_member(d.household_id)
  ))
  with check (exists (
    select 1 from public.dishes d
    join public.sauces s on s.id = sauce_id and s.household_id = d.household_id
    where d.id = dish_id and public.is_household_member(d.household_id)
  ));

-- ============ 函式（security invoker，RLS 照常套用） ============

-- 用預設版本連結醬料。p_replace 不為 null 時取代該項調料文字並承接它的必備或可加。
create or replace function public.link_sauce(p_dish uuid, p_sauce uuid, p_replace text default null, p_required boolean default true)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_name text;
  v_version uuid;
  v_required boolean;
  v_item text;
begin
  select name, default_version_id into v_name, v_version from public.sauces where id = p_sauce;
  if v_name is null then
    raise exception 'sauce_not_found';
  end if;

  if p_replace is not null then
    select case
      when p_replace = any (seasonings) then true
      when p_replace = any (optional_seasonings) then false
    end into v_required
    from public.dishes where id = p_dish;
    if v_required is null then
      raise exception 'item_not_found';
    end if;
    update public.dishes set
      seasonings = array_remove(seasonings, p_replace),
      optional_seasonings = array_remove(optional_seasonings, p_replace)
    where id = p_dish;
    v_item := p_replace;
  else
    v_required := coalesce(p_required, true);
    v_item := v_name;
  end if;

  insert into public.dish_sauces (dish_id, sauce_id, version_id, required, item_name)
  values (p_dish, p_sauce, v_version, v_required, v_item);
end;
$$;

-- 取消連結，把類別名稱放回對應的必備或可加調料（四個清單都沒有時才加）
create or replace function public.unlink_sauce(p_dish uuid, p_sauce uuid)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_required boolean;
  v_item text;
begin
  delete from public.dish_sauces where dish_id = p_dish and sauce_id = p_sauce
  returning required, item_name into v_required, v_item;
  if v_item is null then
    return;
  end if;
  update public.dishes set
    seasonings = case when v_required then array_append(seasonings, v_item) else seasonings end,
    optional_seasonings = case when v_required then optional_seasonings else array_append(optional_seasonings, v_item) end
  where id = p_dish
    and not (v_item = any (ingredients || optional_ingredients || seasonings || optional_seasonings));
end;
$$;

-- 建立醬料與「通用版」（設為預設），並依 link_sauce 連到這道菜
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
  v_sauce uuid := gen_random_uuid();
  v_version uuid := gen_random_uuid();
begin
  select household_id into v_household from public.dishes where id = p_dish and deleted_at is null;
  if v_household is null then
    raise exception 'dish_not_found';
  end if;
  if exists (
    select 1 from public.sauces
    where household_id = v_household and lower(btrim(name)) = lower(btrim(p_name))
  ) then
    raise exception 'sauce_exists';
  end if;

  insert into public.sauces (id, household_id, name, default_version_id)
  values (v_sauce, v_household, btrim(p_name), v_version);
  insert into public.sauce_versions
    (id, sauce_id, label, ingredients, optional_ingredients, seasonings, optional_seasonings)
  values (
    v_version, v_sauce, '通用版',
    coalesce(p_ingredients, '{}'), coalesce(p_optional_ingredients, '{}'),
    coalesce(p_seasonings, '{}'), coalesce(p_optional_seasonings, '{}')
  );
  perform public.link_sauce(p_dish, v_sauce, p_replace, p_required);
  return v_sauce;
end;
$$;

-- 複製來源版本為新版本，並把這道菜改連到新版本
create or replace function public.create_sauce_version(p_dish uuid, p_source uuid, p_label text)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_sauce uuid;
  v_version uuid := gen_random_uuid();
begin
  select sauce_id into v_sauce from public.sauce_versions where id = p_source;
  if v_sauce is null then
    raise exception 'version_not_found';
  end if;
  insert into public.sauce_versions
    (id, sauce_id, label, ingredients, optional_ingredients, seasonings, optional_seasonings, notes)
  select v_version, sauce_id, btrim(p_label), ingredients, optional_ingredients, seasonings, optional_seasonings, notes
  from public.sauce_versions where id = p_source;
  update public.dish_sauces set version_id = v_version where dish_id = p_dish and sauce_id = v_sauce;
  return v_version;
end;
$$;

-- 刪除非預設版本，連到它的菜改連預設版本；回傳改連的未刪除菜數
create or replace function public.delete_sauce_version(p_version uuid)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  v_sauce uuid;
  v_default uuid;
  v_count integer;
begin
  select v.sauce_id, s.default_version_id into v_sauce, v_default
  from public.sauce_versions v join public.sauces s on s.id = v.sauce_id
  where v.id = p_version;
  if v_sauce is null then
    raise exception 'version_not_found';
  end if;
  if v_default = p_version then
    raise exception 'default_version';
  end if;

  select count(*) into v_count
  from public.dish_sauces ds join public.dishes d on d.id = ds.dish_id
  where ds.version_id = p_version and d.deleted_at is null;
  update public.dish_sauces set version_id = v_default where version_id = p_version;
  delete from public.sauce_versions where id = p_version;
  return v_count;
end;
$$;

-- 刪除醬料：先還原所有連結的類別文字，再刪除（版本跟著刪除）
create or replace function public.delete_sauce(p_sauce uuid)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_dish uuid;
begin
  for v_dish in select dish_id from public.dish_sauces where sauce_id = p_sauce loop
    perform public.unlink_sauce(v_dish, p_sauce);
  end loop;
  delete from public.sauces where id = p_sauce;
end;
$$;

-- 醬料改名：類別與舊名稱相同的連結就是醬料本身，一起改名
create or replace function public.rename_sauce(p_sauce uuid, p_name text)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_old text;
begin
  select name into v_old from public.sauces where id = p_sauce;
  if v_old is null then
    raise exception 'sauce_not_found';
  end if;
  update public.sauces set name = btrim(p_name) where id = p_sauce;
  update public.dish_sauces set item_name = btrim(p_name) where sauce_id = p_sauce and item_name = v_old;
end;
$$;

revoke execute on function
  public.link_sauce(uuid, uuid, text, boolean),
  public.unlink_sauce(uuid, uuid),
  public.create_sauce(uuid, text, text[], text[], text[], text[], text, boolean),
  public.create_sauce_version(uuid, uuid, text),
  public.delete_sauce_version(uuid),
  public.delete_sauce(uuid),
  public.rename_sauce(uuid, text)
from public, anon;
grant execute on function
  public.link_sauce(uuid, uuid, text, boolean),
  public.unlink_sauce(uuid, uuid),
  public.create_sauce(uuid, text, text[], text[], text[], text[], text, boolean),
  public.create_sauce_version(uuid, uuid, text),
  public.delete_sauce_version(uuid),
  public.delete_sauce(uuid),
  public.rename_sauce(uuid, text)
to authenticated;
