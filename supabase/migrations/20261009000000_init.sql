-- 家庭、菜、用餐紀錄的資料表、RLS 與 Storage 設定

-- ============ 資料表 ============

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default '我們家',
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  -- MVP：一個人只屬於一個家庭
  user_id uuid not null unique references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  category text not null default 'other'
    check (category in ('staple', 'main', 'veg', 'soup', 'other')),
  methods text[] not null default '{}',
  ingredients text[] not null default '{}',
  nutrition jsonb,
  rating text not null default 'unrated'
    check (rating in ('love', 'ok', 'never', 'unrated')),
  image_path text,
  image_source text check (image_source in ('ai', 'photo')),
  image_status text not null default 'none'
    check (image_status in ('none', 'pending', 'ready', 'failed')),
  image_requested_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dishes_household_idx on public.dishes (household_id) where deleted_at is null;

create table public.custom_methods (
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  primary key (household_id, name)
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('cooked', 'eat_out')),
  eat_out_note text,
  rating_prompt_dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, date)
);

create table public.meal_dishes (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  dish_id uuid references public.dishes (id) on delete set null,
  dish_name_snapshot text not null,
  -- 這一餐對這道菜的評分；null 表示尚未評分
  rating text check (rating in ('love', 'ok', 'never')),
  note text,
  unique (meal_id, dish_id)
);
create index meal_dishes_dish_idx on public.meal_dishes (dish_id);

-- ============ 輔助函式 ============

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger dishes_updated_at before update on public.dishes
  for each row execute function public.set_updated_at();

create or replace function public.generate_invite_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  return code;
end;
$$;

-- 建立家庭：呼叫者成為成員。已屬於家庭時回報錯誤。
create or replace function public.create_household(household_name text default '我們家')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  insert into public.households (name, invite_code)
  values (coalesce(nullif(btrim(household_name), ''), '我們家'), public.generate_invite_code())
  returning id into hid;
  insert into public.household_members (household_id, user_id) values (hid, auth.uid());
  return hid;
end;
$$;

-- 以邀請碼加入家庭。加入前呼叫者還不是成員，無法通過 RLS，所以用 security definer。
create or replace function public.join_household(code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  select id into hid from public.households where invite_code = upper(btrim(code));
  if hid is null then
    raise exception 'invalid_invite_code';
  end if;
  insert into public.household_members (household_id, user_id) values (hid, auth.uid());
  return hid;
end;
$$;

revoke execute on function public.create_household(text) from anon, public;
revoke execute on function public.join_household(text) from anon, public;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;

-- 每道菜上次（自己煮）吃的日期
create view public.dish_last_eaten
with (security_invoker = true)
as
  select md.dish_id, max(m.date) as last_eaten
  from public.meal_dishes md
  join public.meals m on m.id = md.meal_id
  where m.kind = 'cooked' and md.dish_id is not null
  group by md.dish_id;

-- ============ RLS ============

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.dishes enable row level security;
alter table public.custom_methods enable row level security;
alter table public.meals enable row level security;
alter table public.meal_dishes enable row level security;

create policy "members read household" on public.households
  for select to authenticated using (public.is_household_member(id));
create policy "members update household" on public.households
  for update to authenticated using (public.is_household_member(id))
  with check (public.is_household_member(id));

create policy "members read membership" on public.household_members
  for select to authenticated using (public.is_household_member(household_id));

create policy "members manage dishes" on public.dishes
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage custom methods" on public.custom_methods
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage meals" on public.meals
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "members manage meal dishes" on public.meal_dishes
  for all to authenticated
  using (exists (
    select 1 from public.meals m
    where m.id = meal_id and public.is_household_member(m.household_id)
  ))
  with check (
    exists (
      select 1 from public.meals m
      where m.id = meal_id and public.is_household_member(m.household_id)
    )
    and (
      dish_id is null
      or exists (
        select 1 from public.dishes d join public.meals m on m.id = meal_id
        where d.id = dish_id and d.household_id = m.household_id
      )
    )
  );

-- ============ Storage ============

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dish-images', 'dish-images', false, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- 物件路徑為 {household_id}/{dish_id}.webp
create or replace function public.is_member_of_folder(object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  hid uuid;
begin
  begin
    hid := (storage.foldername(object_name))[1]::uuid;
  exception when others then
    return false;
  end;
  return public.is_household_member(hid);
end;
$$;

create policy "members read dish images" on storage.objects
  for select to authenticated
  using (bucket_id = 'dish-images' and public.is_member_of_folder(name));
create policy "members upload dish images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dish-images' and public.is_member_of_folder(name));
create policy "members update dish images" on storage.objects
  for update to authenticated
  using (bucket_id = 'dish-images' and public.is_member_of_folder(name));
create policy "members delete dish images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'dish-images' and public.is_member_of_folder(name));
