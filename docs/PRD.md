# Product Requirements Document (PRD) — My Finance

## 1. Product Summary
**My Finance** is a zero-cost, single-user personal finance management system built for Sri Lankan Rupees (**LKR**, `en-LK` / `si-LK`, `Asia/Colombo`), supporting **English** and **Sinhala**, **Emerald Dark** and **Emerald Light** themes, Android smartphones, Windows laptops/desktops, and modern browsers as an installable Progressive Web App (PWA).

## 2. Goals & Non-Goals
### Goals
- Fast expense entry (5–10 seconds).
- Exact integer minor-unit ledger accounting with zero floating-point errors.
- Empty initial state — zero fake financial data.
- Offline-first encrypted local storage (`Dexie.js` + AES-GCM) with idempotent cloud sync (`Supabase`).
- Complete bilingual support (English & Sinhala) with Unicode-safe reports and PDF/Excel exports.
- Zero monthly subscription cost using free-tier services.

### Non-Goals
- No bank account management or bank API integrations.
- Never store full credit card numbers, CVVs, or card PINs.
- No multi-tenant/shared household billing or paid third-party APIs.

## 3. Core Functional Modules (26 Screens)
1. Splash Screen
2. Login
3. Account Registration
4. Forgot Password
5. Reset Password
6. PIN Setup
7. PIN Unlock
8. Dashboard
9. Add Transaction
10. Edit Transaction
11. Transaction History
12. Transaction Details
13. Cash & Savings Wallet
14. Account Transfers
15. Credit Cards
16. Credit Card Payments
17. Loans & Debts
18. Loan Repayments
19. Monthly Budgets
20. Savings Goals
21. Payment Reminders
22. Reports
23. Notifications
24. Settings
25. Backup & Restore
26. Offline & Sync Status
