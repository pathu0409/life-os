-- Life OS — allow categories to use a free-pick hex color instead of only
-- the curated presets. Run this in the Supabase SQL editor after 0001_init.sql.

alter table public.categories
  add column if not exists custom_color text;

alter table public.categories
  alter column color_preset drop not null;

-- Exactly one of the two must be set (a category is either a preset or a custom color).
alter table public.categories
  drop constraint if exists categories_color_choice_check;

alter table public.categories
  add constraint categories_color_choice_check
  check (
    (color_preset is not null and custom_color is null)
    or (color_preset is null and custom_color is not null)
  );
