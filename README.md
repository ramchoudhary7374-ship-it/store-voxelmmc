# VOXELMMC Store

Single-page Minecraft network store (Next.js App Router, TypeScript, Tailwind, PostgreSQL + Drizzle).

- **Catalog**: `src/lib/catalog.ts` is the server-only, immutable source of truth (names, prices, labels, perks, command templates, server mapping). The browser only receives `getPublicCatalog()` (no commands).
- **Checkout**: `POST /api/checkout` → Zod validation → order rebuilt from the catalog → idempotent pending order persisted → FamGateway UPI session (`POST /api/create-order`). Orders become *paid* only via an HMAC-verified webhook (`POST /api/webhooks/famgateway`, `X-FamGateway-Signature`) or authenticated server-to-server `verify-order.php`.
- **Delivery**: verified payment creates outbox rows in `delivery_jobs` (unique per item/unit). The worker claims with `FOR UPDATE SKIP LOCKED`, retries only connection failures, and parks ambiguous RCON outcomes as `needs_review` (operator endpoint: `/api/admin/deliveries`, requires `ADMIN_API_TOKEN`).
- **Bootstrap**: `src/instrumentation.ts` runs an idempotent, non-destructive, advisory-locked table bootstrap at startup (`AUTO_DB_PUSH=false` to only verify).
- **Payments fail closed**: with no `FAMGATEWAY_API_KEY`, checkout returns 503. `PAYMENTS_MOCK=true` is honoured only outside production.
- **Tests**: `npx vitest run` (DB-backed tests use `DATABASE_URL`).
