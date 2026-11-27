// Edge Function (Deno): вход через Telegram.
// Клиент присылает initData → функция проверяет подпись токеном бота → находит учётную запись, к которой привязан
// этот Telegram (таблица telegram_links), либо создаёт новую → возвращает одноразовый token_hash, который клиент
// меняет на обычную сессию (verifyOtp). Токен бота и ключ администратора живут только в секретах функции.
//
// Секреты: TELEGRAM_BOT_TOKEN (задать вручную). SUPABASE_URL и ключ администратора Supabase подставляет сам.
// Необязательные: AUTH_EMAIL_DOMAIN (по умолчанию telegram.invalid), ALLOWED_ORIGINS, INIT_DATA_MAX_AGE_SECONDS.
//
// Развёртывание: supabase functions deploy telegram-auth --no-verify-jwt
// Флаг нужен, потому что новые «публикуемые» ключи (sb_publishable_...) не являются JWT и встроенную проверку
// платформы не проходят. Функция в любом случае сама проверяет подпись Telegram и без неё ничего не выдаёт.
//
// ВАЖНО: функция не проверена в реальном проекте Supabase — см. docs/SUPABASE.md, раздел «Проверка».

import { adminClient, corsHeaders, json, syntheticDomain } from '../_shared/http.ts';
import { InitDataError, validateInitData } from '../_shared/telegram.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method_not_allowed' }, 405);

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const admin = adminClient();
  if (!botToken || !admin) return json(req, { error: 'server_not_configured' }, 500);

  let initData = '';
  try {
    const body = await req.json();
    initData = typeof body?.initData === 'string' ? body.initData : '';
  } catch {
    return json(req, { error: 'bad_request' }, 400);
  }

  let valid;
  try {
    valid = await validateInitData(initData, botToken, { maxAgeSeconds: Number(Deno.env.get('INIT_DATA_MAX_AGE_SECONDS') ?? 3600) });
  } catch (e) {
    if (e instanceof InitDataError) return json(req, { error: e.code }, 401);
    return json(req, { error: 'auth_failed' }, 401);
  }
  const tgId = valid.user.id;

  // 1. Учётная запись, к которой уже привязан этот Telegram (после привязки к почте это основная запись).
  let email: string | null = null;
  let userId: string | null = null;
  const linked = await admin.from('telegram_links').select('user_id').eq('telegram_id', tgId).limit(1);
  const linkedId = (linked.data?.[0] as { user_id?: string } | undefined)?.user_id;
  if (linkedId) {
    const u = await admin.auth.admin.getUserById(linkedId);
    email = u.data.user?.email ?? null;
    userId = u.data.user?.id ?? null;
  }

  // 2. Привязки нет — создаётся новая учётная запись со служебным адресом (почту можно привязать позже).
  if (!email) {
    email = `tg_${tgId}@${syntheticDomain()}`;
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { telegram_id: tgId, telegram_only: true, username: valid.user.username ?? null, first_name: valid.user.first_name ?? null },
    });
    if (created.error && !/already|exists|registered/i.test(created.error.message)) return json(req, { error: 'user_create_failed' }, 500);
    userId = created.data?.user?.id ?? null;
  }

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return json(req, { error: 'link_failed' }, 500);
  userId = userId ?? link.data?.user?.id ?? null;

  // 3. Запоминаем привязку; при гонке двух запросов побеждает первая запись (повторная вставка игнорируется).
  if (userId && !linkedId) {
    await admin.from('telegram_links').upsert({ telegram_id: tgId, user_id: userId }, { onConflict: 'telegram_id', ignoreDuplicates: true });
  }

  return json(req, { email, token_hash: tokenHash, telegram_id: tgId });
});
