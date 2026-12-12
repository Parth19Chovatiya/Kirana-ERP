---
name: erp-db-seed
description: Run Prisma schema validation, apply PostgreSQL migrations, and seed realistic Indian food, biscuit, and dairy SKUs, storage zones, verified distributors, and test shops in Gandhinagar/Ahmedabad. Use whenever resetting or initializing the local database.
---

# ERP Database Migration & Indian Retail Seed Workflow

## Steps
1. Verify PostgreSQL is running (start via `docker compose up -d postgres` if needed).
2. Inside `packages/database`, run:
   - `pnpm prisma validate`
   - `pnpm prisma migrate dev --name init`
   - `pnpm prisma generate`
3. Execute `packages/database/prisma/seed.ts` (create it if missing) with idempotent `upsert` calls that seed:
   - **Categories:** `Food & Beverages` -> `Biscuits & Cookies`, `Dairy & Fresh`, `Snacks & Namkeen`, `Beverages`.
   - **ProductVariants (with realistic volume cc, weight g, HSN, GST, shelfLifeDays):**
     - Cadbury Oreo Original — `₹10 Pack (43.75g)` (`80cc`, `44g`, `144/case`, `5% GST`, `180d`, ambient)
     - Cadbury Oreo Original — `₹30 Pack (120g)` (`220cc`, `120g`, `48/case`, `5% GST`, `180d`, ambient)
     - Parle-G Gold — `₹10 Pack (100g)` (`150cc`, `100g`, `120/case`, `5% GST`, `180d`, ambient)
     - Amul Taaza Toned Milk — `500ml Pouch` (`520cc`, `515g`, `24/crate`, `0% GST`, `2d`, cold chain)
     - Amul Masti Dahi — `400g Cup` (`450cc`, `410g`, `20/crate`, `0% GST`, `10d`, cold chain)
     - Amul Fresh Paneer — `200g Pack` (`230cc`, `205g`, `20/crate`, `5% GST`, `15d`, cold chain)
   - **Test Tenants (Pincode `382010` Gandhinagar & `380058` Bopal Ahmedabad):**
     - `Shree Krishna Kirana` (`taxProfile: UNREGISTERED`, `kycTier: SHOP_VERIFIED`, `dataOptIn: true`) with 1 `AMBIENT_RACK` and 1 `COLD_COOLER`.
     - `Patel Supermart` (`taxProfile: REGULAR_GST`, `kycTier: GST_VERIFIED`, `dataOptIn: true`) with 2 racks + 1 freezer.
   - **Test Suppliers:**
     - `Gujarat Foods Distributors` (`kycStatus: VERIFIED`, active FSSAI, covers `["382010", "380058"]`, stocks Oreo/Parle-G/Dairy).
     - `Pending Agro Supply` (`kycStatus: PENDING`, used to verify hidden-until-verified KYC rules).
   - **Initial Ledger Entries:** Seed opening `INWARD_GRN` rows in `inventory_ledger` (never mutate stock directly) with realistic near-expiry batches for dairy so FEFO alerts render immediately.
4. Print seeded test login credentials (Shop Owner, Distributor, Admin, Brand Analyst) to the terminal.