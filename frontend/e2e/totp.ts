import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';

const PERIOD = 30_000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function code(secret: string, step: number) {
  const bits = [...secret]
    .map((letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = (digest.at(-1) as number) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * Le téléphone de la personne : calcule les codes à partir de la clé affichée. L'API refuse un code
 * déjà utilisé : attendre alors le suivant, comme sur un vrai téléphone.
 */
export function phone(page: Page, secret: string) {
  let last = 0;
  return async () => {
    const step = Math.max(Math.floor(Date.now() / PERIOD), last + 1);
    // L'API accepte le code suivant avec une période d'avance
    await page.waitForTimeout(Math.max(0, (step - 1) * PERIOD - Date.now() + 500));
    last = step;
    return code(secret, step);
  };
}
