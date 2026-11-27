-- URBANIST: облачное хранение городов. Не проверено в реальном проекте Supabase: см. docs/SUPABASE.md.
-- Все таблицы защищены Row Level Security: пользователь видит и меняет только свои строки.

create extension if not exists postgis with schema extensions;

-- ---------- таблицы ----------

create table public.projects (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  doc jsonb not null,                       -- документ проекта (паспорт города, вид, параметры)
  rev integer not null default 0,           -- номер ревизии; побеждает большая
  deleted_at timestamptz,                   -- мягкое удаление: другие устройства узнают об удалении
  updated_at timestamptz not null default now()
);
create index projects_owner_updated_idx on public.projects (owner, updated_at, id);

create table public.objects (
  id uuid primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('building', 'road', 'railway', 'district', 'enterprise')),
  rev integer not null default 0,
  deleted_at timestamptz,                   -- «надгробие» удалённого объекта
  updated_at timestamptz not null default now(),
  data jsonb not null,                      -- объект целиком (геометрия в метрах, параметры, годы)
  min_x double precision not null,          -- ограничивающий прямоугольник в метрах (локальная система координат)
  min_y double precision not null,
  max_x double precision not null,
  max_y double precision not null,
  bbox extensions.geometry(Polygon, 0) generated always as (extensions.st_makeenvelope(min_x, min_y, max_x, max_y, 0)) stored
);
create index objects_project_updated_idx on public.objects (project_id, updated_at, id);
create index objects_bbox_gist on public.objects using gist (bbox);

create table public.user_templates (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) <= 100),
  data jsonb not null,
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);
create index user_templates_updated_idx on public.user_templates (owner, updated_at, id);

create table public.project_backups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null default '',
  created_at timestamptz not null default now(),
  payload jsonb not null                    -- полный экспорт проекта (тот же формат, что и файл экспорта)
);
create index project_backups_owner_idx on public.project_backups (owner, project_id, created_at desc);

-- ---------- updated_at выставляет сервер (по нему клиенты забирают изменения) ----------

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger projects_touch before insert or update on public.projects for each row execute function public.touch_updated_at();
create trigger objects_touch before insert or update on public.objects for each row execute function public.touch_updated_at();
create trigger user_templates_touch before insert or update on public.user_templates for each row execute function public.touch_updated_at();

-- ---------- Row Level Security ----------

alter table public.projects enable row level security;
alter table public.objects enable row level security;
alter table public.user_templates enable row level security;
alter table public.project_backups enable row level security;

create policy projects_select on public.projects for select using (owner = (select auth.uid()));
create policy projects_insert on public.projects for insert with check (owner = (select auth.uid()));
create policy projects_update on public.projects for update using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy projects_delete on public.projects for delete using (owner = (select auth.uid()));

create policy objects_select on public.objects for select using (owner = (select auth.uid()));
create policy objects_insert on public.objects for insert with check (
  owner = (select auth.uid())
  and exists (select 1 from public.projects p where p.id = project_id and p.owner = (select auth.uid()))
);
create policy objects_update on public.objects for update using (owner = (select auth.uid())) with check (
  owner = (select auth.uid())
  and exists (select 1 from public.projects p where p.id = project_id and p.owner = (select auth.uid()))
);
create policy objects_delete on public.objects for delete using (owner = (select auth.uid()));

create policy templates_select on public.user_templates for select using (owner = (select auth.uid()));
create policy templates_insert on public.user_templates for insert with check (owner = (select auth.uid()));
create policy templates_update on public.user_templates for update using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy templates_delete on public.user_templates for delete using (owner = (select auth.uid()));

create policy backups_select on public.project_backups for select using (owner = (select auth.uid()));
create policy backups_insert on public.project_backups for insert with check (owner = (select auth.uid()));
create policy backups_delete on public.project_backups for delete using (owner = (select auth.uid()));

-- ---------- функции синхронизации ----------
-- Выполняются от имени вызывающего (security invoker), поэтому RLS действует и внутри.
-- Запись применяется только если её ревизия строго больше серверной: устаревшее устройство не затрёт новое.
-- При равных ревизиях побеждает сервер (клиент получит серверную версию при следующем забирании изменений).

create or replace function public.sync_upsert_projects(p_rows jsonb)
returns table (out_id uuid, out_applied boolean)
language plpgsql
as $$
declare
  r jsonb;
  n integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'sync_upsert_projects: ожидается массив не длиннее 500 записей';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.projects as t (id, owner, name, doc, rev, deleted_at)
    values ((r->>'id')::uuid, auth.uid(), coalesce(r->>'name', ''), r->'doc', (r->>'rev')::integer, nullif(r->>'deleted_at', '')::timestamptz)
    on conflict (id) do update
      set name = excluded.name, doc = excluded.doc, rev = excluded.rev, deleted_at = excluded.deleted_at
      where t.rev < excluded.rev and t.owner = auth.uid();
    get diagnostics n = row_count;
    out_id := (r->>'id')::uuid;
    out_applied := n > 0;
    return next;
  end loop;
end $$;

create or replace function public.sync_upsert_objects(p_rows jsonb)
returns table (out_id uuid, out_applied boolean)
language plpgsql
as $$
declare
  r jsonb;
  n integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'sync_upsert_objects: ожидается массив не длиннее 500 записей';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.objects as t (id, project_id, owner, kind, rev, deleted_at, data, min_x, min_y, max_x, max_y)
    values (
      (r->>'id')::uuid, (r->>'project_id')::uuid, auth.uid(), r->>'kind', (r->>'rev')::integer,
      nullif(r->>'deleted_at', '')::timestamptz, r->'data',
      (r->>'min_x')::double precision, (r->>'min_y')::double precision, (r->>'max_x')::double precision, (r->>'max_y')::double precision
    )
    on conflict (id) do update
      set kind = excluded.kind, rev = excluded.rev, deleted_at = excluded.deleted_at, data = excluded.data,
          min_x = excluded.min_x, min_y = excluded.min_y, max_x = excluded.max_x, max_y = excluded.max_y
      where t.rev < excluded.rev and t.owner = auth.uid();
    get diagnostics n = row_count;
    out_id := (r->>'id')::uuid;
    out_applied := n > 0;
    return next;
  end loop;
end $$;

create or replace function public.sync_upsert_templates(p_rows jsonb)
returns table (out_id text, out_applied boolean)
language plpgsql
as $$
declare
  r jsonb;
  n integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'sync_upsert_templates: ожидается массив не длиннее 500 записей';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.user_templates as t (owner, id, data, client_updated_at, deleted_at)
    values (auth.uid(), r->>'id', r->'data', (r->>'client_updated_at')::timestamptz, nullif(r->>'deleted_at', '')::timestamptz)
    on conflict (owner, id) do update
      set data = excluded.data, client_updated_at = excluded.client_updated_at, deleted_at = excluded.deleted_at
      where t.client_updated_at < excluded.client_updated_at;
    get diagnostics n = row_count;
    out_id := r->>'id';
    out_applied := n > 0;
    return next;
  end loop;
end $$;

-- Удаление проекта: мягкое (другие устройства узнают), объекты удаляются сразу. Ревизия поднимается так, чтобы удаление
-- побеждало любые «отставшие» правки с других устройств.
create or replace function public.sync_delete_project(p_id uuid)
returns void
language plpgsql
as $$
begin
  delete from public.objects where project_id = p_id and owner = auth.uid();
  update public.projects set deleted_at = now(), rev = rev + 1000000 where id = p_id and owner = auth.uid();
end $$;

revoke execute on function public.sync_upsert_projects(jsonb), public.sync_upsert_objects(jsonb),
  public.sync_upsert_templates(jsonb), public.sync_delete_project(uuid) from public, anon;
grant execute on function public.sync_upsert_projects(jsonb), public.sync_upsert_objects(jsonb),
  public.sync_upsert_templates(jsonb), public.sync_delete_project(uuid) to authenticated;
