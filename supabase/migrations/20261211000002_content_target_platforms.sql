-- Add target social networks array to content_items (Instagram, TikTok, YouTube)
alter table public.content_items
  add column if not exists target_platforms text[] not null default '{}'::text[]
  check (target_platforms <@ array['INSTAGRAM', 'TIKTOK', 'YOUTUBE']::text[]);
