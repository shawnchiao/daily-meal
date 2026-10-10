-- 調料另外存放（只存名稱，不分必備／可加）
alter table public.dishes add column seasonings text[] not null default '{}';
