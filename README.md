# Digital Invitations (Naila)

Next.js 15 (App Router) + TypeScript, deployed on Vercel. Storage: Cloudflare R2 or Vercel Blob (`src/lib/storage.ts`). Database: Neon Postgres (`db/schema.sql`, local dev fallback `data/store.json`).

## Local development & checks

```bash
npm install
npm run hooks:install  # activates tracked .githooks/
npm run dev            # http://localhost:3000 (dev demo links: /dev)
npm run verify         # tsc + eslint + agent invariants + node test suite
```

- Environment variables: copy `.env.example` → `.env.local` (production values live in Vercel Project → Settings → Environment Variables).
- Database tables: `node --env-file=.env.local scripts/db-setup.mjs` (pass `--import-local` to migrate `data/store.json`; set `NAILA_DB=postgres` to run locally against Neon).
- Production build while `npm run dev` is running: `NEXT_DIST_DIR=.next-prod npx next build && NEXT_DIST_DIR=.next-prod npx next start -p 3124`.

## External dashboard setup (outside the repo)

- **First admin**: create the first `/admin/login` account using the `ADMIN_TOKEN` setup code.
- **Microsoft Clarity**: before setting `NEXT_PUBLIC_CLARITY_PROJECT_ID`, turn **Cookies OFF** in the Clarity dashboard (**Settings → Setup**) so cookieless consent mode matches the site's denied storage consent.
- **Paymob**: configure `PAYMOB_*` env vars and set the transaction-processed callback URL in the Paymob dashboard to `{SITE_URL}/api/payments/paymob/webhook`. Until configured, checkout offers manual transfer methods only.
- **Cloudflare R2** (if used instead of `BLOB_READ_WRITE_TOKEN`): attach a custom public domain (Range requests are required for iOS video), issue an Object Read & Write token scoped to the bucket, and paste `r2-cors.json` with the real origin into Bucket → Settings → CORS policy (browser uploads fail without CORS).
- **Company books** (`/admin/books`, quick voice/text entry at `/admin/books/add`): set `GEMINI_API_KEY` (Google AI Studio). Run `scripts/db-setup.mjs` once to create the `ledger` table.
- **Retention cron**: Vercel calls `GET /api/cron/retention` daily (`vercel.json`) using `CRON_SECRET`.

Product rules, package feature matrix, guest CSV/Excel import rules, analytics/privacy boundaries, and template invariants are enforced in code (`src/lib/*`, `eslint-rules/naila.mjs`, `scripts/check-agent-invariants.mjs`) and verified by `npm run verify`.
