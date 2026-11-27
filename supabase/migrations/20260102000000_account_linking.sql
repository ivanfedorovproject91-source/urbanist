-- URBANIST: единая учётная запись для входа через Telegram и по почте.
-- Не проверено в реальном проекте Supabase: см. docs/SUPABASE.md.
--
-- Идея: пользователь Supabase один; Telegram-идентификатор привязан к нему записью в telegram_links.
-- Привязка подтверждается одноразовым кодом с двух сторон (см. Edge Function link-account).

-- Соответствие «идентификатор Telegram → пользователь». Один Telegram — одна учётная запись.
create table public.telegram_links (
  telegram_id bigint primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index telegram_links_user_idx on public.telegram_links (user_id);

-- Одноразовые коды привязки. В базе хранится только хэш (SHA-256) кода; срок жизни ограничен.
create table public.link_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index link_codes_user_idx on public.link_codes (user_id);

alter table public.telegram_links enable row level security;
alter table public.link_codes enable row level security;

-- Пользователь может видеть и снять собственную привязку Telegram. Создаётся привязка только функциями сервера.
create policy telegram_links_select on public.telegram_links for select using (user_id = (select auth.uid()));
create policy telegram_links_delete on public.telegram_links for delete using (user_id = (select auth.uid()));
-- У link_codes политик нет: клиенты не могут читать и менять коды, доступ только у серверных функций (service role).

-- Объединение учётных записей: все данные p_from переходят к p_to. Выполняется одной транзакцией.
-- Вызывается только Edge Function link-account после проверки обеих сторон.
create or replace function public.merge_accounts(p_from uuid, p_to uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_from is null or p_to is null or p_from = p_to then
    return;
  end if;
  update public.projects set owner = p_to where owner = p_from;
  update public.objects set owner = p_to where owner = p_from;
  -- шаблон с тем же идентификатором у принимающей записи остаётся как есть
  update public.user_templates t set owner = p_to
    where t.owner = p_from and not exists (select 1 from public.user_templates x where x.owner = p_to and x.id = t.id);
  update public.project_backups set owner = p_to where owner = p_from;
  update public.telegram_links set user_id = p_to where user_id = p_from;
  delete from public.link_codes where user_id in (p_from, p_to);
end $$;

revoke execute on function public.merge_accounts(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_accounts(uuid, uuid) to service_role;
