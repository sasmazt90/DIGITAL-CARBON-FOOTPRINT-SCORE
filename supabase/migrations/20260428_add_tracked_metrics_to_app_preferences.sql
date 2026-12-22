alter table public.app_preferences
add column if not exists tracked_metrics jsonb not null default '{}'::jsonb;
