const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64 в варианте для адресов (без «=»). Нужен и в браузере, и на сервере Apps Script. */
export function base64Url(bytes: number[]): string {
  let out = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | (b & 0xff);
    bits += 8;
    while (bits >= 6) { bits -= 6; out += ALPHABET[(acc >> bits) & 63]; }
    acc &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(acc << (6 - bits)) & 63];
  return out;
}
