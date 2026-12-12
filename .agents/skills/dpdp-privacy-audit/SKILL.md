---
name: dpdp-privacy-audit
description: Audit API routes, Prisma queries, and SQL views under the Brand Intelligence Portal to verify strict DPDP Act compliance, zero PII/margin/udhaar leakage, opt-in consent filtering, and a minimum 10-store k-anonymity threshold per pincode. Use before completing Phase 4 or modifying analytics code.
---

# DPDP Act Privacy & Tenant Isolation Audit

## Checklist to Run
1. Scan all controllers, services, and SQL views touching `/brand` or analytics endpoints.
2. **PII Firewall Check:** Confirm NO response payload or SQL `SELECT` includes:
   - `tenantId`, `shopName`, `ownerName`, `phone`, `addressLine`, `gstin`
   - `CustomerAccount` or `udhaar` balances
   - Individual store `unitCostInr`, wholesale buy price, or profit margin
3. **Consent Gate Check:** Verify every analytics query strictly filters `Tenant.dataOptIn = true`.
4. **K-Anonymity Check:** Verify every pincode/ward aggregation enforces `HAVING COUNT(DISTINCT tenant_id) >= 10` (or returns a suppressed/insufficient-density payload instead of leaking small clusters).
5. **Tenant Isolation Check:** Scan `/shop` endpoints to ensure `tenantId` is always read from the verified JWT payload—never trusted from `req.body` or query params.
6. Output a concise PASS/FAIL report listing exact file paths and line numbers for any violation, and fix failures before finishing.