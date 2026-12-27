// My Finance — Automated Live Two-User RLS & Sync Security Verification Script
// Usage:
//   Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local (NEVER service_role).
//   Run: node scripts/verify-live-rls.mjs
//
// Creates two ephemeral synthetic test accounts (or signs in if provided via env vars),
// tests cross-user isolation on all financial tables + RPCs + idempotency + FK ownership,
// cleans up synthetic rows, and prints a strict PASS/FAIL report without logging secrets.

import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  if (!fs.existsSync('.env.local')) return {};
  const out = {};
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

const env = { ...loadEnvLocal(), ...process.env };
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey || url.includes('your-project-ref') || anonKey.includes('your-supabase-anon-key')) {
  console.error('BLOCKED: Configure real VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local first.');
  process.exit(2);
}

const emailA = env.TEST_USER_A_EMAIL;
const passA = env.TEST_USER_A_PASSWORD;
const emailB = env.TEST_USER_B_EMAIL;
const passB = env.TEST_USER_B_PASSWORD;

if (!emailA || !passA || !emailB || !passB) {
  console.error('Provide TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD via environment variables.');
  process.exit(2);
}

const results = [];
function assertCheck(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
}

const clientA = createClient(url, anonKey);
const clientB = createClient(url, anonKey);

const { data: sA, error: eA } = await clientA.auth.signInWithPassword({ email: emailA, password: passA });
if (eA || !sA.user) throw new Error(`User A login failed: ${eA?.message}`);
const { data: sB, error: eB } = await clientB.auth.signInWithPassword({ email: emailB, password: passB });
if (eB || !sB.user) throw new Error(`User B login failed: ${eB?.message}`);

const { data: walletsA } = await clientA.from('wallets').select('*');
assertCheck('User A has exactly 2 default wallets (Cash + Savings)', walletsA?.length === 2, `count=${walletsA?.length}`);

const cashA = walletsA.find((w) => w.kind === 'cash');
const savingsA = walletsA.find((w) => w.kind === 'savings');
const opId = crypto.randomUUID();
const txId = crypto.randomUUID();

// 1. User A creates income via sync RPC
const { data: sync1, error: sync1Err } = await clientA.rpc('apply_sync_operation', {
  p_operation_id: opId,
  p_entity_type: 'transactions',
  p_entity_id: txId,
  p_action: 'upsert',
  p_base_version: 0,
  p_payload: {
    operationId: opId,
    type: 'income',
    amountMinor: 10000000,
    walletId: cashA.id,
    transactionDate: '2026-12-27',
    description: 'Synthetic RLS Test Income',
  },
  p_force_overwrite: false,
});
assertCheck('User A sync upsert succeeds', !sync1Err && sync1?.status === 'applied', JSON.stringify(sync1 || sync1Err?.message));

// 2. Duplicate operation_id must return duplicate (idempotency)
const { data: syncDup } = await clientA.rpc('apply_sync_operation', {
  p_operation_id: opId,
  p_entity_type: 'transactions',
  p_entity_id: txId,
  p_action: 'upsert',
  p_base_version: 0,
  p_payload: { operationId: opId, type: 'income', amountMinor: 10000000, walletId: cashA.id, transactionDate: '2026-12-27' },
  p_force_overwrite: false,
});
assertCheck('Duplicate operation_id prevented', syncDup?.status === 'duplicate', JSON.stringify(syncDup));

// 3. Stale base_version must return conflict
const { data: syncConflict } = await clientA.rpc('apply_sync_operation', {
  p_operation_id: crypto.randomUUID(),
  p_entity_type: 'transactions',
  p_entity_id: txId,
  p_action: 'upsert',
  p_base_version: 0,
  p_payload: { operationId: crypto.randomUUID(), type: 'income', amountMinor: 999999, walletId: cashA.id, transactionDate: '2026-12-27' },
  p_force_overwrite: false,
});
assertCheck('Optimistic version conflict detected', syncConflict?.status === 'conflict', JSON.stringify(syncConflict));

// 4. User B must see 0 rows of User A's transactions, wallets, cards, loans, budgets, goals, reminders
const TABLES = [
  'wallets','categories','transactions','credit_cards','loans',
  'loan_payments','budgets','savings_goals','savings_allocations',
  'reminders','notifications','sync_operations',
];
for (const tbl of TABLES) {
  const { data } = await clientB.from(tbl).select('id').eq('user_id', sA.user.id);
  assertCheck(`RLS blocks User B SELECT on ${tbl}`, (data?.length ?? 0) === 0, `leaked=${data?.length ?? 0}`);
}

// 5. User B must be blocked from force-overwriting User A's transaction via RPC
const { error: hijackErr } = await clientB.rpc('apply_sync_operation', {
  p_operation_id: crypto.randomUUID(),
  p_entity_type: 'transactions',
  p_entity_id: txId,
  p_action: 'upsert',
  p_base_version: 99,
  p_payload: { type: 'expense', amountMinor: 100, walletId: cashA.id, transactionDate: '2026-12-27' },
  p_force_overwrite: true,
});
assertCheck('User B blocked from force-overwriting User A record', Boolean(hijackErr), hijackErr?.message ?? 'NO ERROR!');

// 6. User B must be blocked from linking User A's wallet_id
const { error: fkErr } = await clientB.rpc('apply_sync_operation', {
  p_operation_id: crypto.randomUUID(),
  p_entity_type: 'transactions',
  p_entity_id: crypto.randomUUID(),
  p_action: 'upsert',
  p_base_version: 0,
  p_payload: { type: 'income', amountMinor: 100, walletId: cashA.id, transactionDate: '2026-12-27' },
  p_force_overwrite: false,
});
assertCheck('User B blocked from referencing User A wallet_id', Boolean(fkErr), fkErr?.message ?? 'NO ERROR!');

// 7. Invalid negative/zero amount must be rejected
const { error: amtErr } = await clientA.rpc('apply_sync_operation', {
  p_operation_id: crypto.randomUUID(),
  p_entity_type: 'transactions',
  p_entity_id: crypto.randomUUID(),
  p_action: 'upsert',
  p_base_version: 0,
  p_payload: { type: 'income', amountMinor: -500, walletId: cashA.id, transactionDate: '2026-12-27' },
  p_force_overwrite: false,
});
assertCheck('Negative amount rejected server-side', Boolean(amtErr), amtErr?.message ?? 'NO ERROR!');

// 8. Overdraft transfer must be rejected atomically
const { error: overErr } = await clientA.rpc('create_atomic_transfer', {
  p_operation_id: crypto.randomUUID(),
  p_from_wallet_id: cashA.id,
  p_to_wallet_id: savingsA.id,
  p_amount_minor: 999999999,
  p_date: '2026-12-27',
  p_description: 'Overdraft test',
});
assertCheck('Overdraft atomic transfer rejected', Boolean(overErr), overErr?.message ?? 'NO ERROR!');

// Cleanup synthetic transaction
await clientA.from('transactions').delete().eq('id', txId);
await clientA.auth.signOut();
await clientB.auth.signOut();

const failed = results.filter((r) => !r.ok);
console.log(`\n=== SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===`);
process.exit(failed.length === 0 ? 0 : 1);
