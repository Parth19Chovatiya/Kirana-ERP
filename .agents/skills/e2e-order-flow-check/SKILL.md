---
name: e2e-order-flow-check
description: Verify the end-to-end Shopkeeper ERP and Verified Distributor loop in the browser and database—testing food category stock, space capacity limits, tax-profile billing, live PO sync to distributor inbox, and one-tap GRN stock update. Use after finishing Phase 1 or Phase 2 features.
---

# End-to-End ERP & Distributor Verification Flow

## Automated & Browser Verification Steps
1. Run `pnpm typecheck` across the monorepo and fix any TypeScript errors.
2. Ensure backend (`apps/api`) and frontend (`apps/web`) dev servers are running cleanly with zero console/500 errors.
3. Verify **Phase 1 Core Flow** in browser:
   - Log in as `Shree Krishna Kirana` (`UNREGISTERED`).
   - Navigate `Food & Beverages -> Biscuits & Cookies -> Cadbury Oreo -> ₹10 Pack`.
   - Confirm rack volume % and cold-cooler % render accurately from `inventory_ledger`.
   - Attempt to add a dairy item (`Amul Taaza 500ml`) into an `AMBIENT_RACK` and verify the cold-chain guard blocks it.
   - Bill 5 packets of `Oreo ₹10` and verify the receipt renders as a `CASH_MEMO` (no GST lines) and appends a `-5` row to `inventory_ledger`.
4. Verify **Phase 2 Distributor Sync Flow** (once built):
   - Confirm `Pending Agro Supply` (`PENDING`) is NOT visible in shopkeeper distributor search.
   - Place a refill order for `Oreo ₹10 Pack x 30` with `Gujarat Foods Distributors` (`VERIFIED`).
   - Confirm the order appears live in the Distributor Inbox with Shop Name, Owner, Items (`30`), and Total Payable.
   - Advance status to `OUT_FOR_DELIVERY`, tap **Confirm GRN** as shopkeeper, and confirm `inventory_ledger` gained `+30` units and rack occupancy increased.
5. Report every check as PASS or FAIL with screenshots or terminal outputs.