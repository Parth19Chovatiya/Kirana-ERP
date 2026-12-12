# AGENTS.md — Retail ERP, Verified Distributor Network & Supply-Chain Intelligence

## 1. Mission & Product Scope
This monorepo implements a three-sided Indian B2B Retail ERP and Supply-Chain Intelligence platform:
1. **Shopkeeper & Warehouse ERP:** 4-level food/dairy inventory catalog, ambient rack and cold-storage space tracking, lightweight shop KYC, 3 legal GST tax modes, offline-first POS/stock-count capture, automated financial statements, and constrained ML auto-ordering.
2. **Verified Distributor Portal:** Ola-style gated KYC onboarding (GSTIN, active FSSAI, geo-tagged godown, bank proof), live wholesale catalog, instant Purchase Order (PO) inbox, and delivery-to-GRN sync.
3. **Dairy & FMCG Brand Intelligence Portal (Monetization Layer):** Read-only, PII-stripped territory analytics (pincode velocity, stockout hour radar, expiry early warning, cold-storage capacity index).

## 2. Tech Stack & Monorepo Layout
Use `pnpm` workspaces. Keep local development lightweight (single PostgreSQL instance; no Kafka or ClickHouse in MVP).

- `apps/web` — Next.js (App Router, TypeScript, Tailwind CSS, IndexedDB for offline POS queue). Houses Shopkeeper, Distributor, Admin KYC, and Brand Portals under clean route groups: `/shop`, `/distributor`, `/admin`, `/brand`.
- `apps/api` — NestJS (TypeScript, Prisma Client, Socket.IO for live PO updates).
- `services/ml-engine` — Python 3.11+ FastAPI microservice (`pandas`, `numpy`, `lightgbm`) for demand forecasting and space/budget-constrained auto-PO drafts (Phase 3).
- `packages/database` — Shared Prisma schema, migrations, and seed scripts (`PostgreSQL`).
- `packages/shared` — Shared Zod schemas, TypeScript DTOs, GST calculation helpers, and unit-conversion utilities.

## 3. Non-Negotiable Engineering Invariants
NEVER violate these rules in any phase:

1. **Append-Only Ledgers (Zero Direct Balance Mutation):**
   - Never update a `currentStock` column directly. Compute stock per `(tenantId, storageZoneId, variantId, batchNumber)` by aggregating immutable rows in `inventory_ledger`.
   - Never overwrite cash, `udhaar`, or P&L balances directly. Record every sale, GRN, expense, and settlement as balanced double-entry rows in `accounting_entries` (`sum(debitInr) == sum(creditInr)` per transaction).
2. **4-Level Global SKU Master & Physical Conversions:**
   - Every product follows `Department -> Category -> Brand/Product -> ProductVariant` (e.g., `Food -> Biscuits -> Oreo -> ₹10 Pack (43.75g)`).
   - Store `unitVolumeCc`, `packWeightGrams`, `unitsPerCase`, `eanBarcode`, `hsnCode`, and `gstRatePercent` on `ProductVariant`.
   - Every inward order or manual stock entry must validate remaining `StorageZone` volume (`maxVolumeCc`) and weight (`maxWeightGrams`), plus cold-chain compatibility (`requiresColdChain` items must go into `COLD_COOLER` or `FREEZER`).
3. **Lightweight Shop Verification & 3 Legal Tax Profiles:**
   - Shops MUST be allowed to onboard without a GSTIN (`taxProfile: UNREGISTERED` default for turnover under ₹40 lakh).
   - Billing endpoints must respect `tenant.taxProfile`:
     - `UNREGISTERED` -> prints `CASH_MEMO` (MRP-inclusive, zero GST lines).
     - `COMPOSITION` -> prints `BILL_OF_SUPPLY` (no line-item GST charged to buyer).
     - `REGULAR_GST` -> prints `GST_TAX_INVOICE` (full HSN + CGST/SGST breakup).
   - NEVER implement any hidden "kaccha bill", dual-ledger, or sales-deletion mode.
   - NEVER auto-transmit tax data to any external government API; keep tax exports strictly owner-triggered.
4. **Gated Ola-Style Distributor Visibility:**
   - Distributors (`Supplier`) MUST NOT appear in shopkeeper refill search or auto-order routing unless `kycStatus === 'VERIFIED'` AND (`fssaiExpiry > now()` for food categories).
   - Keep `supplierType` unified (`VERIFIED_DISTRIBUTOR`, `BRAND_DIRECT`, `POOLED_HUB`) so all suppliers share one PO pipeline.
5. **Strict Multi-Tenant Isolation & DPDP Act Privacy Firewall:**
   - Every `/shop/*` query MUST scope strictly by authenticated `tenantId`.
   - Every `/brand/*` analytics query MUST:
     - Include only tenants where `dataOptIn === true`.
     - Strip all PII (`tenantId`, shop name, owner name, phone, address, customer `udhaar`, selling margins).
     - Enforce a **k-anonymity threshold of at least 10 distinct opted-in stores per pincode/ward cluster** before returning any metric. If store count is under 10, suppress the cluster.
6. **Indian Retail Conventions:**
   - Currency: INR (`₹`), stored as integer paise (`Int` or `Decimal(12,2)`) — never JS floating-point math for money.
   - Use FEFO (First-Expired, First-Out) sorting for batch deductions and expiry warnings.
   - Always format dates in IST (`Asia/Kolkata`) on the UI.

## 4. Workflow Rules for Antigravity Agents
- Before editing code for any new phase, read `docs/SPEC_AND_ROADMAP.md` and `packages/database/prisma/schema.prisma`.
- Produce a brief implementation plan before scaffolding a new module.
- After completing any phase or feature, run TypeScript typechecks (`pnpm typecheck`), Prisma validation, and verify core UI flows in the browser before marking complete.
- Never commit `.env` secrets or hardcode API keys.