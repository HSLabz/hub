-- ============================================================================
-- The Social Manager — Initial PostgreSQL Schema, Security Grants & RLS
-- Target: Postgres 17.12 (Supabase)
-- ============================================================================

-- 1. Schema prive non expose a PostgREST pour helpers SECURITY DEFINER
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 2. Trigger function auto updated_at (search_path fige)
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 3. Tables metier (ordre topologique des cles etrangeres)

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null check (char_length(trim(name)) between 1 and 120),
  role text not null default 'FOUNDER' check (role in ('FOUNDER')),
  avatar_color text not null default '#FF5A1F' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_created_at_name_idx on public.profiles (created_at asc, name asc);

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create or replace function private.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles
    set email = lower(trim(new.email)),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function private.sync_profile_email_from_auth();

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  pillar text not null default 'ATHLETICS'
    check (pillar in ('ATHLETICS', 'TRAINING', 'CHALLENGE', 'VLOG', 'GEAR_REVIEW', 'OTHER')),
  format text not null default 'SHORT'
    check (format in ('SHORT', 'LONG')),
  status text not null default 'IDEA'
    check (status in ('IDEA', 'SCRIPT', 'TO_SHOOT', 'EDITING', 'READY', 'PUBLISHED')),
  priority text not null default 'MEDIUM'
    check (priority in ('LOW', 'MEDIUM', 'HIGH')),
  hook text,
  script_notes text,
  rush_link text,
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index content_items_status_idx on public.content_items (status);
create index content_items_pillar_idx on public.content_items (pillar);
create index content_items_assignee_id_idx on public.content_items (assignee_id);
create index content_items_created_by_id_idx on public.content_items (created_by_id);
create index content_items_updated_at_idx on public.content_items (updated_at desc, created_at desc);

create trigger set_content_items_updated_at
  before update on public.content_items
  for each row execute function private.set_updated_at();

create table public.publication_slots (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete cascade,
  platform text not null
    check (platform in ('INSTAGRAM_REEL', 'INSTAGRAM_POST', 'TIKTOK', 'YOUTUBE_SHORT', 'YOUTUBE_LONG')),
  scheduled_at timestamptz not null,
  status text not null default 'PLANNED'
    check (status in ('PLANNED', 'PUBLISHED', 'SKIPPED')),
  caption text,
  published_url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index publication_slots_scheduled_at_idx on public.publication_slots (scheduled_at asc, created_at asc);
create index publication_slots_content_item_id_idx on public.publication_slots (content_item_id);
create index publication_slots_platform_idx on public.publication_slots (platform);
create index publication_slots_status_idx on public.publication_slots (status);

create trigger set_publication_slots_updated_at
  before update on public.publication_slots
  for each row execute function private.set_updated_at();

create table public.shoot_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  scheduled_at timestamptz not null,
  location text,
  weather_notes text,
  status text not null default 'PLANNED'
    check (status in ('PLANNED', 'DONE', 'CANCELLED')),
  created_by_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index shoot_sessions_scheduled_at_idx on public.shoot_sessions (scheduled_at desc, created_at desc);
create index shoot_sessions_status_idx on public.shoot_sessions (status);
create index shoot_sessions_created_by_id_idx on public.shoot_sessions (created_by_id);

create trigger set_shoot_sessions_updated_at
  before update on public.shoot_sessions
  for each row execute function private.set_updated_at();

create table public.shot_items (
  id uuid primary key default gen_random_uuid(),
  shoot_session_id uuid not null references public.shoot_sessions(id) on delete cascade,
  content_item_id uuid references public.content_items(id) on delete set null,
  description text not null check (char_length(trim(description)) between 1 and 300),
  shot_type text not null default 'B_ROLL'
    check (shot_type in ('A_ROLL', 'B_ROLL', 'SLOW_MO', 'POV', 'DRONE_WIDE', 'AUDIO')),
  duration_seconds integer check (duration_seconds is null or (duration_seconds >= 1 and duration_seconds <= 3600)),
  status text not null default 'TODO'
    check (status in ('TODO', 'SHOT', 'RETAKE')),
  storage_ref text,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index shot_items_session_order_idx on public.shot_items (shoot_session_id, sort_order asc, created_at asc);
create index shot_items_content_item_id_idx on public.shot_items (content_item_id);
create index shot_items_status_idx on public.shot_items (status);

create trigger set_shot_items_updated_at
  before update on public.shot_items
  for each row execute function private.set_updated_at();

create table public.gear_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  category text not null default 'OTHER'
    check (category in ('CAMERA', 'AUDIO', 'TRIPOD', 'LIGHTING', 'ACCESSORY', 'OTHER')),
  status text not null default 'WISHLIST'
    check (status in ('WISHLIST', 'OWNED', 'SOLD')),
  price_cents integer not null default 0 check (price_cents >= 0 and price_cents <= 100000000),
  purchase_url text,
  purchased_at timestamptz,
  paid_by_user_id uuid references public.profiles(id) on delete set null,
  share_mode text not null default 'SPLIT_50_50'
    check (share_mode in ('SPLIT_50_50', 'PERSONAL', 'CUSTOM')),
  payer_share_percent integer not null default 50 check (payer_share_percent >= 0 and payer_share_percent <= 100),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gear_items_status_idx on public.gear_items (status);
create index gear_items_category_idx on public.gear_items (category);
create index gear_items_paid_by_user_id_idx on public.gear_items (paid_by_user_id);
create index gear_items_updated_at_idx on public.gear_items (updated_at desc, created_at desc);

create trigger set_gear_items_updated_at
  before update on public.gear_items
  for each row execute function private.set_updated_at();

create table public.shoot_gear_checks (
  id uuid primary key default gen_random_uuid(),
  shoot_session_id uuid not null references public.shoot_sessions(id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 120),
  gear_item_id uuid references public.gear_items(id) on delete set null,
  is_checked boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index shoot_gear_checks_session_order_idx on public.shoot_gear_checks (shoot_session_id, sort_order asc, created_at asc);
create index shoot_gear_checks_gear_item_id_idx on public.shoot_gear_checks (gear_item_id);

create trigger set_shoot_gear_checks_updated_at
  before update on public.shoot_gear_checks
  for each row execute function private.set_updated_at();

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  platform text not null default 'GLOBAL'
    check (platform in ('GLOBAL', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE')),
  metric_type text not null default 'FOLLOWERS'
    check (metric_type in ('FOLLOWERS', 'POSTS_PER_WEEK', 'VIEWS', 'MILESTONE')),
  target_value integer not null check (target_value >= 1 and target_value <= 1000000000),
  current_value integer not null default 0 check (current_value >= 0 and current_value <= 1000000000),
  deadline timestamptz,
  completed_at timestamptz,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'COMPLETED', 'PAUSED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goals_status_idx on public.goals (status);
create index goals_platform_idx on public.goals (platform);
create index goals_metric_type_idx on public.goals (metric_type);
create index goals_deadline_idx on public.goals (deadline asc nulls last);

create trigger set_goals_updated_at
  before update on public.goals
  for each row execute function private.set_updated_at();

create table public.metric_snapshots (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('INSTAGRAM', 'TIKTOK', 'YOUTUBE')),
  recorded_at timestamptz not null,
  followers_count integer not null check (followers_count >= 0 and followers_count <= 1000000000),
  monthly_views integer check (monthly_views is null or (monthly_views >= 0 and monthly_views <= 1000000000)),
  notes text,
  created_by_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index metric_snapshots_platform_recorded_at_idx on public.metric_snapshots (platform, recorded_at desc, created_at desc);
create index metric_snapshots_recorded_at_idx on public.metric_snapshots (recorded_at desc);
create index metric_snapshots_created_by_id_idx on public.metric_snapshots (created_by_id);

create table public.social_network_settings (
  platform text primary key check (platform in ('INSTAGRAM', 'TIKTOK', 'YOUTUBE')),
  enabled boolean not null default true,
  color_hex text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create trigger set_social_network_settings_updated_at
  before update on public.social_network_settings
  for each row execute function private.set_updated_at();

-- 4. Vues triees securisees (Postgres 15+ security_invoker = true)
create view public.gear_items_sorted
with (security_invoker = true) as
select
  *,
  case status
    when 'OWNED' then 0
    when 'WISHLIST' then 1
    else 2
  end as status_rank
from public.gear_items;

create view public.goals_sorted
with (security_invoker = true) as
select
  *,
  case when status = 'ACTIVE' then 0 else 1 end as active_rank
from public.goals;

-- 5. Fonctions RPC atomiques (SECURITY INVOKER : respectent strictement RLS)

create or replace function public.ping()
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select true;
$$;

create or replace function public.create_shoot_session_with_children(
  p_session jsonb,
  p_shots jsonb default '[]'::jsonb,
  p_gear_checks jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  insert into public.shoot_sessions (
    id,
    title,
    scheduled_at,
    location,
    weather_notes,
    status,
    created_by_id,
    created_at,
    updated_at
  )
  values (
    coalesce((p_session->>'id')::uuid, gen_random_uuid()),
    p_session->>'title',
    (p_session->>'scheduled_at')::timestamptz,
    p_session->>'location',
    p_session->>'weather_notes',
    coalesce(p_session->>'status', 'PLANNED'),
    (p_session->>'created_by_id')::uuid,
    coalesce((p_session->>'created_at')::timestamptz, now()),
    coalesce((p_session->>'updated_at')::timestamptz, now())
  )
  returning id into v_session_id;

  if jsonb_array_length(coalesce(p_shots, '[]'::jsonb)) > 0 then
    insert into public.shot_items (
      id,
      shoot_session_id,
      content_item_id,
      description,
      shot_type,
      duration_seconds,
      status,
      storage_ref,
      sort_order,
      created_at,
      updated_at
    )
    select
      coalesce((item->>'id')::uuid, gen_random_uuid()),
      v_session_id,
      nullif(item->>'content_item_id', '')::uuid,
      item->>'description',
      coalesce(item->>'shot_type', 'B_ROLL'),
      (item->>'duration_seconds')::integer,
      coalesce(item->>'status', 'TODO'),
      item->>'storage_ref',
      coalesce((item->>'sort_order')::integer, (ord - 1)::integer),
      coalesce((item->>'created_at')::timestamptz, now()),
      coalesce((item->>'updated_at')::timestamptz, now())
    from jsonb_array_elements(p_shots) with ordinality as t(item, ord);
  end if;

  if jsonb_array_length(coalesce(p_gear_checks, '[]'::jsonb)) > 0 then
    insert into public.shoot_gear_checks (
      id,
      shoot_session_id,
      label,
      gear_item_id,
      is_checked,
      sort_order,
      created_at,
      updated_at
    )
    select
      coalesce((item->>'id')::uuid, gen_random_uuid()),
      v_session_id,
      item->>'label',
      nullif(item->>'gear_item_id', '')::uuid,
      coalesce((item->>'is_checked')::boolean, false),
      coalesce((item->>'sort_order')::integer, (ord - 1)::integer),
      coalesce((item->>'created_at')::timestamptz, now()),
      coalesce((item->>'updated_at')::timestamptz, now())
    from jsonb_array_elements(p_gear_checks) with ordinality as t(item, ord);
  end if;

  return v_session_id;
end;
$$;

create or replace function public.create_shot_item(p_shot jsonb)
returns public.shot_items
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session_id uuid := (p_shot->>'shoot_session_id')::uuid;
  v_sort_order integer := (p_shot->>'sort_order')::integer;
  v_created public.shot_items;
begin
  if v_sort_order is null then
    select coalesce(max(s.sort_order) + 1, 0)
      into v_sort_order
    from public.shot_items s
    where s.shoot_session_id = v_session_id;
  end if;

  insert into public.shot_items (
    id,
    shoot_session_id,
    content_item_id,
    description,
    shot_type,
    duration_seconds,
    status,
    storage_ref,
    sort_order,
    created_at,
    updated_at
  )
  values (
    coalesce((p_shot->>'id')::uuid, gen_random_uuid()),
    v_session_id,
    nullif(p_shot->>'content_item_id', '')::uuid,
    p_shot->>'description',
    coalesce(p_shot->>'shot_type', 'B_ROLL'),
    (p_shot->>'duration_seconds')::integer,
    coalesce(p_shot->>'status', 'TODO'),
    p_shot->>'storage_ref',
    v_sort_order,
    coalesce((p_shot->>'created_at')::timestamptz, now()),
    coalesce((p_shot->>'updated_at')::timestamptz, now())
  )
  returning * into v_created;

  return v_created;
end;
$$;

create or replace function public.create_shoot_gear_check(p_check jsonb)
returns public.shoot_gear_checks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session_id uuid := (p_check->>'shoot_session_id')::uuid;
  v_sort_order integer := (p_check->>'sort_order')::integer;
  v_created public.shoot_gear_checks;
begin
  if v_sort_order is null then
    select coalesce(max(g.sort_order) + 1, 0)
      into v_sort_order
    from public.shoot_gear_checks g
    where g.shoot_session_id = v_session_id;
  end if;

  insert into public.shoot_gear_checks (
    id,
    shoot_session_id,
    label,
    gear_item_id,
    is_checked,
    sort_order,
    created_at,
    updated_at
  )
  values (
    coalesce((p_check->>'id')::uuid, gen_random_uuid()),
    v_session_id,
    p_check->>'label',
    nullif(p_check->>'gear_item_id', '')::uuid,
    coalesce((p_check->>'is_checked')::boolean, false),
    v_sort_order,
    coalesce((p_check->>'created_at')::timestamptz, now()),
    coalesce((p_check->>'updated_at')::timestamptz, now())
  )
  returning * into v_created;

  return v_created;
end;
$$;

-- 6. Helper RLS Duo Membership (dans private, SECURITY DEFINER, search_path fige)
create or replace function private.is_duo_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'FOUNDER'
    );
$$;

revoke execute on function private.is_duo_member() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_duo_member() to authenticated;

-- 7. Permissions SQL explicites (zero exposition anon sur les tables)
revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all routines in schema public from anon, public;

grant usage on schema public to authenticated;
grant usage on schema public to anon;

grant execute on function public.ping() to anon, authenticated;
grant execute on function public.create_shoot_session_with_children(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.create_shot_item(jsonb) to authenticated;
grant execute on function public.create_shoot_gear_check(jsonb) to authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.content_items to authenticated;
grant select, insert, update, delete on table public.publication_slots to authenticated;
grant select, insert, update, delete on table public.shoot_sessions to authenticated;
grant select, insert, update, delete on table public.shot_items to authenticated;
grant select, insert, update, delete on table public.gear_items to authenticated;
grant select, insert, update, delete on table public.shoot_gear_checks to authenticated;
grant select, insert, update, delete on table public.goals to authenticated;
grant select, insert, update, delete on table public.metric_snapshots to authenticated;
grant select, insert, update, delete on table public.social_network_settings to authenticated;

grant select on public.gear_items_sorted to authenticated;
grant select on public.goals_sorted to authenticated;

-- 8. Activation RLS sur TOUTES les tables public + Policies Duo
alter table public.profiles enable row level security;
alter table public.content_items enable row level security;
alter table public.publication_slots enable row level security;
alter table public.shoot_sessions enable row level security;
alter table public.shot_items enable row level security;
alter table public.gear_items enable row level security;
alter table public.shoot_gear_checks enable row level security;
alter table public.goals enable row level security;
alter table public.metric_snapshots enable row level security;
alter table public.social_network_settings enable row level security;

create policy "profiles_select_duo"
  on public.profiles for select
  to authenticated
  using ((select private.is_duo_member()));

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id and (select private.is_duo_member()))
  with check ((select auth.uid()) = id and (select private.is_duo_member()));

do $$
declare
  t text;
begin
  foreach t in array array[
    'content_items',
    'publication_slots',
    'shoot_sessions',
    'shot_items',
    'gear_items',
    'shoot_gear_checks',
    'goals',
    'metric_snapshots',
    'social_network_settings'
  ]
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.is_duo_member()));',
      t || '_select_duo', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.is_duo_member()));',
      t || '_insert_duo', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.is_duo_member())) with check ((select private.is_duo_member()));',
      t || '_update_duo', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.is_duo_member()));',
      t || '_delete_duo', t
    );
  end loop;
end;
$$;
