---
description: Mandatory Git commit, push, security, and financial integrity rules for My Finance
---

# My Finance — Persistent Git & Engineering Workflow

1. Always work inside `IT25102118/My_Finance_App` (`https://github.com/IT25102118/My_Finance_App.git`, branch `main`).
2. Before pushing any milestone, execute and verify:
   - `npm run lint`
   - `npm run typecheck`
   - `npm run test`
   - `npm run build`
3. Inspect `git status` and `git diff` to guarantee zero secrets, `.env` files, personal backups, or real financial records are staged.
4. Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `style:`, `docs:`, `test:`, `chore:`, `security:`).
5. Push directly to `main` when allowed; never force push or rewrite remote history.
6. Verify GitHub Actions CI and Cloudflare Pages deployment status when configured. Automatic production deployment from `main` must proceed only after required quality checks pass.
7. Update `docs/PROGRESS.md` after every milestone with commit hash, test summary, and status.
8. Report commit hash and full GitHub commit URL after pushing.
9. Follow `AGENTS.md` and `docs/BUSINESS_RULES.md` strictly.
