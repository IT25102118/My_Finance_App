# UI/UX Specification

## Navigation Architecture
### Mobile Bottom Navigation (< `lg`)
1. Home (`/`)
2. History (`/transactions`)
3. Add Transaction (`/transactions/new` — prominent center circular emerald button)
4. Reports (`/reports`)
5. More (`/more` — drawer/grid linking to Wallet, Credit Cards, Loans, Budgets, Savings, Reminders, Notifications, Settings, Backup, Sync Status)

### Desktop Sidebar (`>= lg`)
- Dashboard (`/`)
- Transactions (`/transactions`)
- Wallet (`/wallets`)
- Credit Cards (`/credit-cards`)
- Loans & Debts (`/loans`)
- Budgets (`/budgets`)
- Savings Goals (`/savings`)
- Reminders (`/reminders`)
- Reports (`/reports`)
- Settings (`/settings`)

### Top Header Bar
- Active page title
- Offline/Sync status pill (clickable → `/sync`)
- Notification bell with unread badge (`/notifications`)
- Theme switcher (Emerald Dark / Light)
- Language switcher (`EN` / `සිං`)
- Quick lock / Profile menu

## Interaction & Quality Standards
- Fast Expense Entry: auto-focuses amount input, defaults to today (`Asia/Colombo`) and Cash in Hand, category chips for 1-tap selection (target 5–10 seconds).
- Every destructive action opens an accessible confirmation dialog.
- Clear empty states with contextual CTAs — zero fake placeholder records.
- Toast notifications via `sonner` for every completed mutation.
- Zero horizontal overflow at `360px`–`1440px` viewports.
