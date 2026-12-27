// My Finance — Secure Local Generator for VAPID Keys & CRON_SECRET
// Writes secrets ONLY to gitignored `.env.push.secrets` — NEVER prints private keys to stdout!
// Usage: node scripts/generate-push-secrets.mjs

import crypto from 'node:crypto';
import fs from 'node:fs';

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });

// Uncompressed P-256 public key bytes (0x04 || x || y)
const rawPub = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(pubJwk.x, 'base64url'),
  Buffer.from(pubJwk.y, 'base64url'),
]);
const rawPriv = Buffer.from(privJwk.d, 'base64url');
const cronSecret = b64url(crypto.randomBytes(32));

const outPath = '.env.push.secrets';
const content = [
  '# GITIGNORED — DO NOT COMMIT — Copy values into Supabase Edge Function secrets',
  `VAPID_PUBLIC_KEY=${b64url(rawPub)}`,
  `VAPID_PRIVATE_KEY=${b64url(rawPriv)}`,
  `CRON_SECRET=${cronSecret}`,
  '',
].join('\n');

fs.writeFileSync(outPath, content, { mode: 0o600 });
console.log(`Generated P-256 VAPID keys + 256-bit CRON_SECRET in ${outPath} (private keys NOT printed).`);
console.log(`Public VAPID key (safe for VITE_WEB_PUSH_VAPID_PUBLIC_KEY): ${b64url(rawPub)}`);
