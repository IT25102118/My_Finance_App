# AGENTS.md — My Finance Workspace Rules

## Repository & Git Workflow (Mandatory)

- **Repository**: `IT25102118/My_Finance_App`
- **Remote URL**: `https://github.com/IT25102118/My_Finance_App.git`
- **Default branch**: `main`

After every successfully completed feature, bug fix, or development milestone:

1. Run relevant tests (`npm run test` — or `npm.cmd run test` on Windows PowerShell).
2. Run linting and TypeScript checks (`npm run lint` and `npm run typecheck`).
3. Verify the production build succeeds (`npm run build`).
4. Review `git diff` and `git status`.
5. Verify no secrets, `.env` files, personal backups, or financial data are staged.
6. Stage only relevant project files.
7. Commit using **Conventional Commits**:
   - `feat:` new functionality
   - `fix:` bug fix
   - `refactor:` code structure improvement
   - `style:` UI styling change
   - `docs:` documentation update
   - `test:` test additions or improvements
   - `chore:` configuration or tooling update
   - `security:` security improvement
8. Push to `main` (or a development branch + PR if `main` is protected).
9. Verify the push succeeded (`git status`, commit hash, remote URL).
10. Verify GitHub Actions CI status and Cloudflare Pages deployment status when configured. Only deploy to production from `main` after required quality checks pass.
11. Report the commit hash and GitHub commit URL.

### Prohibitions
- Never force push, rewrite history, or bypass branch protection.
- Never discard existing user changes without approval.
- Never commit secrets, service-role keys, tokens, or personal financial data.
- Never create empty commits or commit broken/incomplete milestones.
- Never claim tests passed unless executed successfully.
- Never add bank account management or paid services without explicit approval.

## Architecture & Coding Conventions

- **Money**: Always store and calculate amounts in integer minor units (`amount_minor`, LKR cents). Never use floating-point math for financial totals.
- **Ledger Rules**: Follow `docs/BUSINESS_RULES.md` strictly for all transactions, transfers, credit cards, loans, budgets, savings goals, and net worth calculations.
- **Localization**: Support English (`en`) and Sinhala (`si`) via `i18next`. Never hardcode user-visible strings when adding UI.
- **Themes**: Support both **Emerald Dark** and **Emerald Light** using CSS tokens defined in `src/styles/index.css`.
- **Security**: Encrypt offline financial records in IndexedDB via Web Crypto (AES-GCM + PBKDF2). Never store plaintext PINs, passwords, or unencrypted financial records in `localStorage`. Never collect full card numbers, CVVs, or card PINs.
- **Docs**: Keep `docs/PROGRESS.md` updated after every milestone.
