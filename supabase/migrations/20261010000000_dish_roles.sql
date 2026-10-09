-- 菜的分類改為角色與份量（第一階段：新增欄位並回填，保留 category 讓舊版程式仍可運作）

alter table public.dishes
  add column protein numeric(2,1) not null default 0 check (protein in (0, 0.5, 1)),
  add column veg numeric(2,1) not null default 0 check (veg in (0, 0.5, 1)),
  add column is_staple boolean not null default false,
  add column is_soup boolean not null default false,
  add column is_quick boolean not null default false,
  add column optional_ingredients text[] not null default '{}';

update public.dishes set
  protein = case when category = 'main' then 1 else 0 end,
  veg = case when category = 'veg' then 1 else 0 end,
  is_soup = category = 'soup',
  is_staple = category = 'staple';
