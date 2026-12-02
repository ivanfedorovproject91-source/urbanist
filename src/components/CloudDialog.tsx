import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { inputClass } from '@/components/Field';
import { fmt, useT } from '@/i18n/ru';
import { exportProjectToFile, importProjectText } from '@/modules/save/exchangeStorage';
import { linkDeepLink, readBotLink } from '@/modules/cloud/client';
import { getPlatform, usesSystemBack } from '@/modules/telegram';
import { useBackButton } from '@/modules/telegram/useBackButton';
import { useCloudStore } from '@/stores/cloudStore';
import { useProjectStore } from '@/stores/projectStore';

const btn = 'rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700 disabled:cursor-not-allowed disabled:text-ink-500';
const h = 'mb-2 text-[11px] uppercase tracking-wide text-ink-400';

/** Облако (вход, синхронизация, резервные копии) и файлы (экспорт, импорт проекта). */
export function CloudDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const cloud = useCloudStore();
  const projectId = useProjectStore((s) => s.project?.id ?? null);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const inTelegram = getPlatform().kind === 'telegram';
  const [codeInput, setCodeInput] = useState('');
  useBackButton(usesSystemBack() ? onClose : null); // «Назад» (Telegram, Android) закрывает диалог

  useEffect(() => { if (projectId && cloud.auth === 'signedIn') void cloud.loadBackups(projectId); }, [projectId, cloud.auth]); // eslint-disable-line react-hooks/exhaustive-deps

  const doExport = async () => {
    if (!projectId) return;
    setProblem(null); setMessage(null);
    try {
      await useProjectStore.getState().saveNow();
      const mode = await exportProjectToFile(projectId);
      if (mode !== 'cancelled') setMessage(mode === 'shared' ? t.cloud.exportedShared : t.cloud.exported);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Не удалось экспортировать проект');
    }
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null); setMessage(null); setOpened(null);
    try {
      const out = await importProjectText(await file.text());
      cloud.bump();
      setMessage(`${fmt(t.cloud.imported, { name: out.name, objects: out.objects })}${out.warnings.length ? `. ${out.warnings.join('; ')}` : ''}`);
      setOpened(out.projectId);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Не удалось импортировать файл');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label={t.cloud.title}>
      <div className="max-h-full w-full max-w-lg space-y-5 overflow-y-auto rounded border border-ink-600 bg-ink-900 p-4 text-ink-200">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-100">{t.cloud.title}</h2>
          <button className={btn} onClick={onClose}>{t.cloud.close}</button>
        </div>

        <section>
          <h3 className={h}>{t.cloud.button}</h3>
          {!cloud.configured && <p className="text-[12px] text-ink-300">{t.cloud.notConfigured}</p>}
          {cloud.configured && cloud.auth !== 'signedIn' && (
            <div className="space-y-3">
              <p className="text-[12px] text-ink-300">{t.cloud.signedOut}</p>
              {inTelegram && <button className={btn} disabled={cloud.auth === 'signingIn'} onClick={() => void cloud.signInTelegram()}>{t.cloud.signInTelegram}</button>}
              <label className="block">
                <span className="mb-1 block text-[11px] uppercase tracking-wide text-ink-400">{t.cloud.emailLabel}</span>
                <input className={inputClass} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className={btn} onClick={() => void cloud.signInEmail(email)}>{t.cloud.sendLink}</button>
            </div>
          )}
          {cloud.configured && cloud.auth === 'signedIn' && (
            <div className="space-y-2">
              <p>{t.cloud.signedInAs}: <span className="text-ink-100">{cloud.userLabel}</span></p>
              <p className="text-[12px] text-ink-300">
                {t.sync[cloud.sync]} · {t.cloud.lastSync}: {cloud.lastSyncAt ? new Date(cloud.lastSyncAt).toLocaleString('ru-RU') : t.cloud.never}
              </p>
              {cloud.lastReport && (
                <p className="text-[12px] text-ink-300">
                  {fmt(t.cloud.report, { pushed: cloud.lastReport.pushed, pulled: cloud.lastReport.pulled, conflicts: cloud.lastReport.conflicts })}
                  {cloud.lastReport.rejected > 0 && ` · ${fmt(t.cloud.rejected, { n: cloud.lastReport.rejected })}`}
                </p>
              )}
              <p className="text-[12px] text-ink-400">{t.cloud.conflictsNote}</p>
              <div className="flex flex-wrap gap-2">
                <button className={btn} disabled={cloud.sync === 'syncing'} onClick={() => void cloud.syncNow()}>{t.cloud.syncNow}</button>
                <button className={btn} onClick={() => void cloud.signOut()}>{t.cloud.signOut}</button>
              </div>
            </div>
          )}
          {cloud.notice && <p className="mt-2 text-[12px] text-emerald-300">{cloud.notice}</p>}
          {cloud.error && <p className="mt-2 text-[12px] text-red-400">{cloud.error}</p>}
        </section>

        {cloud.configured && cloud.auth === 'signedIn' && (
          <section className="space-y-3">
            <h3 className={h}>{t.cloud.account}</h3>
            <p className="text-[12px] text-ink-300">{t.cloud.accountNote}</p>
            <p className="text-[12px]">
              {t.cloud.emailStatus}: <span className="text-ink-100">{cloud.hasRealEmail ? t.cloud.emailYes : t.cloud.emailNo}</span>
              {' · '}{t.cloud.telegramStatus}: <span className="text-ink-100">{cloud.telegramLinked ? t.cloud.linked : t.cloud.notLinked}</span>
            </p>
            <div className="space-y-2">
              <button className={btn} onClick={() => void cloud.createLinkCode()}>{t.cloud.getCode}</button>
              {cloud.linkCode && <LinkCodeView code={cloud.linkCode.code} expiresAt={cloud.linkCode.expiresAt} fromTelegram={!cloud.hasRealEmail} />}
            </div>
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-[11px] uppercase tracking-wide text-ink-400">{t.cloud.enterCode}</span>
                <input className={`${inputClass} font-mono uppercase tracking-widest`} value={codeInput} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="XXXXX-XXXXX" onChange={(e) => setCodeInput(e.target.value)} />
              </label>
              <button className={btn} disabled={codeInput.trim().length < 6} onClick={async () => { if (await cloud.consumeLinkCode(codeInput)) setCodeInput(''); }}>{t.cloud.bind}</button>
            </div>
            {cloud.telegramLinked && cloud.hasRealEmail && (
              <button className={btn} onClick={() => { if (window.confirm(t.cloud.unlinkConfirm)) void cloud.unlinkTelegram(); }}>{t.cloud.unlink}</button>
            )}
          </section>
        )}

        {cloud.configured && cloud.auth === 'signedIn' && (
          <section>
            <h3 className={h}>{t.cloud.backups}</h3>
            {!projectId && <p className="text-[12px] text-ink-400">{t.cloud.needProject}</p>}
            {projectId && (
              <div className="space-y-2">
                <button className={btn} onClick={() => void cloud.createBackup(projectId)}>{t.cloud.createBackup}</button>
                {cloud.backups.length === 0 && <p className="text-[12px] text-ink-400">{t.cloud.noBackups}</p>}
                <ul className="space-y-1">
                  {cloud.backups.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 rounded border border-ink-700 px-2 py-1">
                      <span className="min-w-0 truncate text-[12px]">{new Date(b.createdAt).toLocaleString('ru-RU')}</span>
                      <button className={btn} onClick={async () => { const id = await cloud.restoreBackup(b.id); if (id) setOpened(id); }}>{t.cloud.restore}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <section>
          <h3 className={h}>{t.cloud.files}</h3>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={!projectId} onClick={() => void doExport()}>{t.cloud.export}</button>
            <button className={btn} onClick={() => fileRef.current?.click()}>{t.cloud.import}</button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void doImport(e.target.files?.[0])} />
          </div>
          {!projectId && <p className="mt-2 text-[12px] text-ink-400">{t.cloud.needProject}</p>}
          <p className="mt-2 text-[12px] text-ink-400">{t.cloud.importNote}</p>
          {message && <p className="mt-2 text-[12px] text-emerald-300">{message}</p>}
          {problem && <p className="mt-2 text-[12px] text-red-400">{problem}</p>}
          {opened && <button className={`${btn} mt-2`} onClick={() => { onClose(); navigate(`/project/${opened}`); }}>{t.cloud.open}</button>}
        </section>
      </div>
    </div>
  );
}

/** Код привязки: крупно, с остатком времени, копированием и (если задан бот) глубокой ссылкой для Telegram. */
function LinkCodeView({ code, expiresAt, fromTelegram }: { code: string; expiresAt: string; fromTelegram: boolean }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const bot = readBotLink();
  const shown = `${code.slice(0, 5)}-${code.slice(5)}`;
  return (
    <div className="space-y-2 rounded border border-ink-600 bg-ink-800 p-3">
      <div className="select-all font-mono text-xl tracking-widest text-ink-100">{shown}</div>
      <p className="text-[12px] text-ink-300">{fmt(t.cloud.codeValid, { time: new Date(expiresAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) })}</p>
      <p className="text-[12px] text-ink-300">{fromTelegram ? t.cloud.codeFromTelegram : t.cloud.codeFromWeb}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={btn} onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { /* буфер недоступен */ } }}>{t.cloud.copy}</button>
        {bot && !fromTelegram && <a className={`${btn} inline-block`} href={linkDeepLink(bot, code)} target="_blank" rel="noreferrer">{t.cloud.deepLink}</a>}
        {copied && <span className="text-[12px] text-emerald-300">{t.cloud.copied}</span>}
      </div>
    </div>
  );
}
