-- 調料也分必備／可加：seasonings 為必備調料，新增可加調料
alter table public.dishes add column optional_seasonings text[] not null default '{}';
