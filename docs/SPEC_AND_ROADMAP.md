# Product Specification & 4-Phase Build Roadmap

## Core User Personas & Portals
1. **Shopkeeper / Warehouse Manager (`/shop`)**
   - Manages food & dairy stock via `Food -> Category -> Brand -> Pack Variant`.
   - Tracks ambient rack and cold-storage (visi-cooler/freezer) fill percentage live.
   - Records demand via fast POS billing OR frictionless weekly closing stock counts (`Opening + Verified GRN - Closing = True Sold`).
   - Refills stock from local Verified Distributors with live space/budget guardrails.
   - Views automated P&L, cash flow, GST summary (if applicable), `udhaar` ledger, and one-tap Auto-PO approvals.
2. **Verified Distributor (`/distributor`)**
   - Completes Ola-style KYC (PAN/Aadhaar, GSTIN, FSSAI license + expiry, geo-tagged godown photo, serviceable pincodes, bank details).
   - Manages SKU catalog with wholesale rates, MOQ, available stock, and delivery ETA.
   - Receives real-time POs showing Shop Name, Owner, Address, Line Items, Unit Rate, GST, and Total Payable.
   - Moves orders through `PLACED -> ACCEPTED -> PACKED -> OUT_FOR_DELIVERY` and confirms physical shop presence on first drop.
3. **Platform KYC Admin (`/admin`)**
   - Reviews pending distributor and shop KYC documents, approves or rejects with reason, and suspends expired FSSAI accounts.
4. **Dairy & FMCG Brand Planner (`/brand`)**
   - Paid read-only dashboard showing anonymized pincode-level demand velocity, stockout-hour radar (critical for 48–72h milk/curd/paneer), expiry/spoilage early warning, ward-level rack/cooler capacity index, and trade-scheme lift.

---

## Phase 1: Foundation, Food Catalog, Space Tracker & Shop Onboarding (START HERE)
**Goal:** Working end-to-end shopkeeper ERP for inventory, space capacity, tax-compliant billing, and weekly stock counts.
- Initialize `pnpm` monorepo (`apps/web`, `apps/api`, `packages/database`, `packages/shared`) + `docker-compose.yml` for PostgreSQL.
- Apply `packages/database/prisma/schema.prisma` and seed Indian food/dairy categories, SKUs (Oreo ₹10/₹30, Parle-G ₹5/₹10, Amul Taaza 500ml Milk, Amul Masti Curd 400g, Paneer 200g), sample shops, and storage zones.
- Implement JWT + Role-based auth (`SHOP_OWNER`, `DISTRIBUTOR`, `ADMIN`, `BRAND_ANALYST`).
- Build Shop Onboarding with lightweight KYC upload (GPS + shopfront photo + Gumasta/FSSAI/Udyam) and `taxProfile` selector (`UNREGISTERED`, `COMPOSITION`, `REGULAR_GST`).
- Build Shop Dashboard:
  - Hierarchical Food/Dairy Inventory browser (`Food -> Biscuits -> Oreo -> ₹10 Pack`).
  - Live Rack & Cold-Storage Capacity bars (volume % and weight %, warning over 85%, blocking over 100%).
  - Inward GRN entry (batch number + expiry date + target zone).
  - Fast POS Billing (barcode/quick search, payment mode, tax-profile-aware receipt) + Quick Weekly Closing Stock Count screen.
- **Done Criteria:** Shopkeeper logs in, adds 30 packets of `Oreo ₹10` into an Ambient Rack and 20 pouches of `Milk 500ml` into a Cold Cooler, bills 10 Oreo packs, and sees stock, rack volume %, and FEFO expiry alerts update immediately from the append-only ledger.

## Phase 2: Ola-Style Verified Distributors & Live Order Sync
**Goal:** Closed-loop B2B stock refill between shops and verified local distributors.
- Build Distributor KYC onboarding portal and Admin KYC approval panel (`PENDING -> UNDER_REVIEW -> VERIFIED -> SUSPENDED`), including automatic FSSAI expiry guard.
- Build Distributor Catalog management (wholesale price, MOQ, available qty, ETA, serviceable pincodes).
- Build Shopkeeper Refill Flow:
  - Pick SKU (e.g., `Oreo ₹10 Pack`, Qty `30`).
  - View only `VERIFIED` distributors covering the shop's pincode, sorted transparently by Lowest Price / Fastest ETA / Fill Rate.
  - Pre-order validation against remaining `StorageZone` capacity and `budgetCapInr`.
- Implement Socket.IO live order sync: placing a PO pushes instantaneously to the Distributor Inbox with Shop Name, Owner, Address, Items, and Total Payable.
- Implement order lifecycle (`ACCEPTED -> PACKED -> OUT_FOR_DELIVERY`) and Shopkeeper **One-Tap GRN Confirm**, which automatically writes `INWARD_GRN` rows to `inventory_ledger` and marks `firstDeliveryVerified = true` on the shop.

## Phase 3: Financial Statements & ML Constrained Auto-Ordering
**Goal:** Automated accounting plus Python-driven replenishment drafts.
- Hook every `SaleInvoice`, `INWARD_GRN`, expense, and `udhaar` settlement into append-only double-entry `accounting_entries`.
- Build Financial Statements UI: Live P&L, Cash Flow, `Udhaar` Aging Ledger, Supplier Payables, and private owner-only GST Summary export (plus private ₹36 lakh turnover alert for `UNREGISTERED` shops).
- Stand up `services/ml-engine` (Python FastAPI):
  - Generate synthetic 6-month Indian kirana/dairy sales dataset for training/testing.
  - Tier 1 forecaster (weighted moving average + day-of-week + festival multiplier) and Tier 2 (LightGBM when 90+ days exist).
  - Constrained reorder calculator respecting: (1) velocity + lead time + safety stock, (2) remaining zone volume, (3) `budgetCapInr`, (4) distributor MOQ/case size.
- Build Shopkeeper "Pending Auto-POs" screen for one-tap approval before dispatch.

## Phase 4: Paid Dairy & FMCG Brand Intelligence Portal
**Goal:** Monetizable, DPDP-compliant supply-chain analytics layer.
- Build scheduled PostgreSQL materialized views / ETL job stripping all PII and filtering strictly for `dataOptIn = true` and `COUNT(DISTINCT tenant_id) >= 10` per pincode.
- Build Brand Portal (`/brand`) with 4 widgets:
  1. Daily Pincode Demand & Stockout-Hour Radar.
  2. Expiry & Spoilage Early Warning (`daysToSell > daysToExpiry`).
  3. Ward-Level Ambient Rack & Cold-Storage Capacity Index.
  4. Trade Scheme & New Launch Lift Tracker.