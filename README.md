# KalaStock — Smart Inventory & Recipe Costing for F&B Businesses

> **Know your stock. Control your costs. Grow your business.**

KalaStock is a multi-tenant B2B back-office SaaS designed for cafés, bakeries, and restaurants to manage raw material stock, unit conversions, nested BOM recipes, kitchen production batches, POS CSV sales imports, negative-stock settlements, stock opname reconciliation, real-time ingredient COGS reporting, and daily operational digests.

---

## Key Engineering Highlights

| Pillar | Implementation |
|---|---|
| **Zero-Float Decimal Ledger** | 50-digit `decimal.js` (`ROUND_HALF_UP`) + string-only decimal API contracts; zero IEEE-754 floating-point drift on quantities, WMA unit costs, or IDR totals. |
| **Append-Only Inventory Ledger** | Single transactional writer (`InventoryDomainService`), deterministic ascending row locking (`FOR UPDATE`), idempotency keys (`T21`), PostgreSQL immutability triggers (`T25`), and `reconcileOutletLedger()` parity verification (`T40`). |
| **F&B-Realistic Negative Stock & Settlement** | Only valid sales (`SALE_OUT`) may cross below zero; subsequent supplier receipts (`PURCHASE_IN`, `PRODUCTION_IN`, `COUNT_ADJUSTMENT_IN`) settle oldest deficits atomically, preserve original sales COGS snapshots (`T24`), and attribute variances via separate `cost_adjustments` + `VALUE_ADJUSTMENT` (`qty_delta = 0`). |
| **Nested BOM & Read-Only Costing** | Up to 5 nested levels (`T07`), cycle detection under organization lock (`T06`), `STOCKED` vs `MAKE_TO_ORDER` boundary (`T08`), historical recipe interval resolution (`T23`), and zero-mutation HPP & What-If Cost Simulator (`T38`). |
| **Multi-Tenant Security & Compliance** | Fail-closed PostgreSQL 17 Row-Level Security (`NOBYPASSRLS` `kalastock_app`), granular V1 RBAC (`OWNER`, `MANAGER`, `INVENTORY_STAFF`, `SALES_STAFF`), server-side cost redaction (`T36`), CSRF origin guard & brute-force rate limiter (`T39`), OWASP CWE-1236 formula-safe CSV export (`T39`), and recursive audit secret redaction (`T42`). |
| **Persistent PostgreSQL Outbox** | Zero-Redis job queue using `FOR UPDATE SKIP LOCKED` with worker lease recovery (`T30`), 1 daily digest per outlet per IANA timezone business date (`T41`), and bounded exponential backoff for opt-in Telegram delivery outside inventory transactions (`T31`). |
| **Accessible Pastel SaaS UI** | Next.js 15 App Router (17 routes) + `@kalastock/ui` design system with automated WCAG 2.2 AA contrast verification (`≥ 4.5:1`, `T46`) and 360px+ responsive layout. |

---

## Monorepo Architecture

```text
KalaStock/
├── apps/
│   ├── api/                 # NestJS 11 REST API, Prisma 6, PostgreSQL 17 RLS migrations, 31 test suites
│   └── web/                 # Next.js 15 App Router workspace (17 routes, same-origin /api/v1 proxy)
├── packages/
│   ├── contracts/           # Zod DTOs, decimal string schemas, canonical error codes & OpenAPI check
│   ├── domain/              # Pure zero-I/O calculators (WMA, negative stock, BOM, costing, reports, CSV safety)
│   └── ui/                  # Pastel SaaS tokens, IDR/qty decimal formatters & WCAG 2.2 AA contrast engine
├── docs/                    # PRD, SDD, DESIGN_SYSTEM, TEST_PLAN, BACKLOG, RUNBOOK & CASE_STUDY
└── .github/workflows/ci.yml # Multi-stage GitHub Actions CI (unit -> PG 17 RLS integration -> Next.js build)
```

---

## Tech Stack (Pinned)

- **Runtime & Package Manager:** Node.js `24.x`, pnpm `12.25.1`
- **Backend:** NestJS `11`, Prisma `6`, PostgreSQL `17` (RLS + triggers), `decimal.js`, Zod
- **Frontend:** Next.js `15`, React `19`, TypeScript `5.8` (strict + `exactOptionalPropertyTypes`)
- **Testing:** Node built-in test runner (domain/contracts/UI), Jest + real PostgreSQL 17 integration tests (no SQLite substitutes)

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js `>= 24.0.0`, pnpm `12.x`, Docker (or local PostgreSQL `17`)

### 2. Install & Build Workspace Packages
```bash
pnpm install
pnpm --filter @kalastock/contracts build
pnpm --filter @kalastock/domain build
pnpm --filter @kalastock/ui build
pnpm --filter @kalastock/api exec prisma generate
```

### 3. Start PostgreSQL 17 & Apply Migrations
```bash
docker compose up -d postgres
pnpm --filter @kalastock/api exec prisma migrate deploy
```

### 4. Seed Synthetic Demo Outlet (*Kopi Kala Kemang*)
```bash
pnpm --filter @kalastock/api exec ts-node scripts/seed-demo.ts
```
Demo Owner login: `owner@kopikala.demo` / `DemoPassword123!`

### 5. Run API & Web Locally
```bash
# Terminal 1 (API on http://127.0.0.1:3001)
pnpm --filter @kalastock/api dev

# Terminal 2 (Web on http://localhost:3000 with same-origin /api/v1 proxy)
pnpm --filter @kalastock/web dev
```

---

## Verification & Quality Gates

```bash
pnpm --filter @kalastock/contracts test    # DTOs, decimal validation & OpenAPI parity
pnpm --filter @kalastock/domain test       # 39 pure domain calculator & CSV safety tests
pnpm --filter @kalastock/ui test           # Decimal formatters & WCAG 2.2 AA contrast audit
pnpm --filter @kalastock/api typecheck     # Strict TypeScript check
pnpm --filter @kalastock/api test          # Real PostgreSQL 17 integration + Golden Path + Security
pnpm --filter @kalastock/web build         # Production Next.js 15 build across all 17 routes
```

---

## Known V1 Scope & Limitations

Per `docs/PRD.md` and `docs/BACKLOG.md`, the following capabilities are intentionally deferred beyond V1:
- Multi-outlet operational stock transfers & consolidated multi-branch P&L (V1 enforces 1 active outlet per organization, while keeping the multi-tenant schema ready).
- Purchase Orders (PO), partial receiving, lot/expiry-date FEFO tracking, and full general-ledger accounting.
- Direct real-time POS webhooks/adapters (V1 uses deterministic POS CSV import with receipt fingerprinting) and official WhatsApp Business integration (V1 uses In-App + opt-in Telegram).
- Brute-force rate limiter uses in-process memory in V1 (scale horizontally with shared store when running multiple API replicas).

For operational walkthroughs, architecture tradeoffs, and backup/restore drills, see:
- [docs/CASE_STUDY_AND_DEMO.md](docs/CASE_STUDY_AND_DEMO.md)
- [docs/RUNBOOK_BACKUP_RESTORE.md](docs/RUNBOOK_BACKUP_RESTORE.md)
