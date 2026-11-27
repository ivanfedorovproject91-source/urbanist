// Edge Function (Deno): привязка входа через Telegram и через почту к одной учётной записи.
//
// create  — вошедший пользователь получает одноразовый код (10 минут, одно использование, в базе только хэш).
// consume — другая сторона вводит код и доказывает свою личность: сессией (Authorization: Bearer <JWT>) или
//           подписанным initData Telegram. Обе стороны подтверждены → записи связываются; если у обеих уже есть
//           данные, они объединяются в основную запись (с настоящей почтой) одной транзакцией merge_accounts.
//           Ответ — одноразовый token_hash основной записи: клиент входит под ней (verifyOtp).
//
// Развёртывание: supabase functions deploy link-account --no-verify-jwt   (JWT проверяется внутри функции).
// ВАЖНО: функция не проверена в реальном проекте Supabase — см. docs/SUPABASE.md, раздел «Проверка».

import { adminClient, corsHeaders, json, syntheticDomain } from '../_shared/http.ts';
import { CODE_TTL_MS, decidePrimary, generateCode, hashCode, isPlausibleCode, MAX_ACTIVE_CODES, normalizeCode, type AccountInfo } from '../_shared/linking.ts';
import { InitDataError, validateInitData } from '../_shared/telegram.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  if (!admin) return json(req, { error: 'server_not_configured' }, 500);

  let body: { action?: string; code?: string; initData?: string };
  try { body = await req.json(); } catch { return json(req, { error: 'bad_request' }, 400); }

  // Сессия пользователя (если есть). Публикуемый ключ — не JWT, getUser для него вернёт ошибку: это «нет сессии».
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  let sessionUser: AccountInfo | null = null;
  if (token) {
    const { data, error } = await admin.auth.getUser(token);
    if (!error && data.user) sessionUser = { id: data.user.id, email: data.user.email ?? null };
  }

  // ---------- create ----------
  if (body.action === 'create') {
    if (!sessionUser) return json(req, { error: 'not_signed_in' }, 401);
    await admin.from('link_codes').delete().eq('user_id', sessionUser.id).lt('expires_at', new Date().toISOString());
    const old = await admin.from('link_codes').select('code_hash').eq('user_id', sessionUser.id).order('created_at', { ascending: false });
    const extra = (old.data ?? []).slice(MAX_ACTIVE_CODES - 1).map((r: { code_hash: string }) => r.code_hash);
    if (extra.length > 0) await admin.from('link_codes').delete().in('code_hash', extra);
    const code = generateCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const ins = await admin.from('link_codes').insert({ code_hash: await hashCode(code), user_id: sessionUser.id, expires_at: expiresAt });
    if (ins.error) return json(req, { error: 'code_create_failed' }, 500);
    return json(req, { code, expiresAt });
  }

  // ---------- consume ----------
  if (body.action !== 'consume') return json(req, { error: 'bad_request' }, 400);
  const code = normalizeCode(body.code ?? '');
  if (!isPlausibleCode(code)) return json(req, { error: 'invalid_code' }, 400);

  // Личность подающей код стороны: Telegram (подпись initData) и/или сессия.
  let tgId: number | null = null;
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (body.initData) {
    if (!botToken) return json(req, { error: 'server_not_configured' }, 500);
    try {
      tgId = (await validateInitData(body.initData, botToken, { maxAgeSeconds: Number(Deno.env.get('INIT_DATA_MAX_AGE_SECONDS') ?? 3600) })).user.id;
    } catch (e) {
      return json(req, { error: e instanceof InitDataError ? e.code : 'auth_failed' }, 401);
    }
  }
  if (tgId === null && !sessionUser) return json(req, { error: 'not_signed_in' }, 401);

  // Код одноразовый: удаляется до любых действий, повторное использование невозможно.
  const hash = await hashCode(code);
  const found = await admin.from('link_codes').delete().eq('code_hash', hash).gt('expires_at', new Date().toISOString()).select('user_id');
  const ownerId = (found.data?.[0] as { user_id?: string } | undefined)?.user_id;
  if (!ownerId) return json(req, { error: 'invalid_code' }, 404);

  const info = async (id: string): Promise<AccountInfo | null> => {
    const u = await admin.auth.admin.getUserById(id);
    return u.data.user ? { id: u.data.user.id, email: u.data.user.email ?? null } : null;
  };
  const owner = await info(ownerId);
  if (!owner) return json(req, { error: 'invalid_code' }, 404);

  // Учётная запись подающей стороны.
  let consumer: AccountInfo | null = null;
  let tgToBind: number | null = null;
  if (tgId !== null) {
    const m = await admin.from('telegram_links').select('user_id').eq('telegram_id', tgId).limit(1);
    const mappedId = (m.data?.[0] as { user_id?: string } | undefined)?.user_id;
    if (mappedId) consumer = await info(mappedId);
    else tgToBind = tgId; // у этого Telegram ещё нет учётной записи: просто привязываем его к владельцу кода
  } else {
    consumer = sessionUser;
  }
  if (consumer && consumer.id === owner.id && tgToBind === null) {
    return json(req, { error: 'same_account' }, 400);
  }

  let primary = owner;
  let merged = false;
  if (consumer && consumer.id !== owner.id) {
    const decision = decidePrimary(owner, consumer, syntheticDomain());
    if (!decision.ok) return json(req, { error: decision.error }, 409);
    primary = decision.primary;
    const rpc = await admin.rpc('merge_accounts', { p_from: decision.secondary.id, p_to: decision.primary.id });
    if (rpc.error) return json(req, { error: 'merge_failed' }, 500);
    await admin.auth.admin.deleteUser(decision.secondary.id); // данные уже перенесены; остатки удаляются каскадом
    merged = true;
  }
  if (tgToBind !== null) {
    const bind = await admin.from('telegram_links').upsert({ telegram_id: tgToBind, user_id: primary.id }, { onConflict: 'telegram_id' });
    if (bind.error) return json(req, { error: 'bind_failed' }, 500);
  }

  // Основной записи — одноразовый токен входа.
  if (!primary.email) return json(req, { error: 'link_failed' }, 500);
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: primary.email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return json(req, { error: 'link_failed' }, 500);
  return json(req, { email: primary.email, token_hash: tokenHash, primary_user_id: primary.id, merged });
});
