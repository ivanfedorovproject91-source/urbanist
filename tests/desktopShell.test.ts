import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Код оболочки написан на CommonJS (его запускает Electron), поэтому подключается через require.
const require = createRequire(import.meta.url);
const { resolveAppFile, mimeFor } = require('../desktop/lib/appFiles.cjs');
const { findAuthLink } = require('../desktop/lib/deepLink.cjs');
const { loadWindowState, DEFAULTS } = require('../desktop/lib/windowState.cjs');

const root = path.resolve('/app/web');
const files = new Set([path.join(root, 'index.html'), path.join(root, 'assets', 'index-abc.js'), path.join(root, 'favicon.svg')]);
const isFile = (p: string) => files.has(p);
const at = (p: string) => resolveAppFile(root, `app://urbanist${p}`, isFile);

describe('раздача файлов веб-сборки', () => {
  it('корень и маршруты приложения получают index.html', () => {
    const index = path.join(root, 'index.html');
    expect(at('/')).toBe(index);
    expect(at('')).toBe(index);
    expect(at('/city/abc123')).toBe(index);
    expect(at('/project/42')).toBe(index);
  });

  it('существующие файлы отдаются как есть', () => {
    expect(at('/assets/index-abc.js')).toBe(path.join(root, 'assets', 'index-abc.js'));
    expect(at('/favicon.svg')).toBe(path.join(root, 'favicon.svg'));
  });

  it('несуществующий файл с расширением — 404, а не страница приложения', () => {
    expect(at('/assets/missing.js')).toBeNull();
    expect(at('/logo.png')).toBeNull();
  });

  it('нельзя выйти за пределы папки сборки', () => {
    expect(at('/../secret.txt')).toBeNull();
    expect(at('/%2e%2e/%2e%2e/secret.txt')).toBeNull();
    expect(at('/..%5C..%5Csecret.txt')).toBeNull();
    expect(at('/a%00b')).toBeNull();
  });

  it('тип содержимого определяется по расширению', () => {
    expect(mimeFor('a/b.js')).toContain('javascript');
    expect(mimeFor('a/b.css')).toContain('text/css');
    expect(mimeFor('a/b.wasm')).toBe('application/wasm');
    expect(mimeFor('a/b.WEBP')).toBe('image/webp');
    expect(mimeFor('a/b.unknown')).toBe('application/octet-stream');
  });
});

describe('ссылки urbanist://', () => {
  it('находит ссылку входа среди аргументов командной строки', () => {
    const link = 'urbanist://auth#access_token=a&refresh_token=b';
    expect(findAuthLink(['C:\\Urbanist\\Urbanist.exe', '--flag', link])).toBe(link);
  });

  it('игнорирует всё остальное', () => {
    expect(findAuthLink(['Urbanist.exe'])).toBeNull();
    expect(findAuthLink(['https://auth/'])).toBeNull();
    expect(findAuthLink(['urbanist://delete-everything'])).toBeNull();
    expect(findAuthLink(['urbanist://auth' + 'x'.repeat(9000)])).toBeNull();
  });
});

describe('положение окна', () => {
  const displays = [{ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }];

  it('без сохранённого состояния — размеры по умолчанию', () => {
    expect(loadWindowState(path.join('/no/such/dir'), displays)).toEqual({ ...DEFAULTS, maximized: false });
  });
});
