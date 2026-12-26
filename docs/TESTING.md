# Testing Strategy — My Finance

## Automated Commands
```bash
npm run lint       # ESLint (React hooks, TypeScript rules)
npm run typecheck  # TypeScript strict mode across src + config
npm run test       # Vitest + React Testing Library + fake-indexeddb
npm run build      # Vite production build + PWA service worker generation
npm run test:e2e   # Playwright desktop & mobile E2E suite
```

## Coverage Focus
1. **Financial Business Rules (15/15)**: Dedicated unit tests in `src/tests/financeEngine.test.ts` validating income, expense, transfers, credit card purchases/repayments/interest, loans borrowed/lent/repayments/interest, opening balances, savings allocations, edits/deletes, idempotent sync deduplication, and net worth formula.
2. **Money & Security Utilities**: Minor-unit conversion/formatting (`en-LK` / `si-LK`), Web Crypto AES-GCM round-trip, PBKDF2 PIN verification, spreadsheet formula-injection sanitization, backup validation.
3. **UI & Components**: Localization toggling, transaction entry, empty states, dashboard rendering.
4. **Offline & Sync Engine**: Queue persistence, retry, duplicate suppression, conflict detection.
5. **E2E Responsive Flows**: Desktop (`1280x720`) & Mobile (`Pixel 7`) navigation, adding transactions, transfers, theme/language switch, zero horizontal overflow.

## Manual Pre-Release Verification (Supabase Live Instance)
- Cross-user RLS isolation test: create two test accounts in Supabase, confirm User B receives zero rows from User A across all 16 tables.
- Multi-device sync check: add transaction on Android PWA, verify sync on Windows desktop browser.
- Android Chrome PWA installation check: open HTTPS URL, tap "Install App", verify standalone splash & icon.
- Sinhala PDF check: export a report containing Sinhala descriptions/categories and verify ligatures visually.
