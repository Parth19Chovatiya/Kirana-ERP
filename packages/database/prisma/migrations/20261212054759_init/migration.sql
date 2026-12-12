-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SHOP_OWNER', 'SHOP_STAFF', 'DISTRIBUTOR', 'ADMIN', 'BRAND_ANALYST');

-- CreateEnum
CREATE TYPE "ShopKycTier" AS ENUM ('BASIC_UNVERIFIED', 'SHOP_VERIFIED', 'GST_VERIFIED');

-- CreateEnum
CREATE TYPE "ShopKycDocType" AS ENUM ('GUMASTA_SHOP_ACT', 'FSSAI_BASIC', 'UDYAM_MSME', 'UTILITY_BILL', 'RENT_AGREEMENT', 'GST_CERTIFICATE');

-- CreateEnum
CREATE TYPE "TaxProfile" AS ENUM ('UNREGISTERED', 'COMPOSITION', 'REGULAR_GST');

-- CreateEnum
CREATE TYPE "StorageZoneType" AS ENUM ('AMBIENT_RACK', 'COLD_COOLER', 'FREEZER', 'GODOWN_FLOOR');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('INWARD_GRN', 'POS_SALE', 'WEEKLY_COUNT_ADJUSTMENT', 'DAMAGE_EXPIRY', 'RETURN_TO_SUPPLIER');

-- CreateEnum
CREATE TYPE "SupplierType" AS ENUM ('VERIFIED_DISTRIBUTOR', 'BRAND_DIRECT', 'POOLED_HUB');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'VERIFIED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "SupplierDocType" AS ENUM ('OWNER_PAN', 'OWNER_AADHAAR', 'GSTIN_CERT', 'FSSAI_LICENSE', 'GODOWN_GEO_PHOTO', 'CANCELLED_CHEQUE');

-- CreateEnum
CREATE TYPE "PoSource" AS ENUM ('MANUAL', 'AUTO_ML_DRAFT', 'AUTO_ML_APPROVED');

-- CreateEnum
CREATE TYPE "PoStatus" AS ENUM ('DRAFT_AUTO', 'PLACED', 'ACCEPTED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED_GRN', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvoiceType" AS ENUM ('CASH_MEMO', 'BILL_OF_SUPPLY', 'GST_TAX_INVOICE');

-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'UPI', 'CARD', 'UDHAAR', 'SPLIT');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "tenantId" TEXT,
    "supplierId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "shopName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "addressLine" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Gujarat',
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "kycTier" "ShopKycTier" NOT NULL DEFAULT 'BASIC_UNVERIFIED',
    "kycDocType" "ShopKycDocType",
    "kycDocUrl" TEXT,
    "shopfrontPhotoUrl" TEXT,
    "firstDeliveryVerified" BOOLEAN NOT NULL DEFAULT false,
    "taxProfile" "TaxProfile" NOT NULL DEFAULT 'UNREGISTERED',
    "gstin" TEXT,
    "budgetCapInr" DECIMAL(12,2) NOT NULL DEFAULT 25000,
    "autoOrderRule" TEXT NOT NULL DEFAULT 'LOWEST_LANDED_PRICE',
    "dataOptIn" BOOLEAN NOT NULL DEFAULT false,
    "dataOptInAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorageZone" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "zoneType" "StorageZoneType" NOT NULL,
    "maxVolumeCc" INTEGER NOT NULL,
    "maxWeightGrams" INTEGER NOT NULL,
    "tempMinC" INTEGER,
    "tempMaxC" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isFoodCategory" BOOLEAN NOT NULL DEFAULT true,
    "isPerishable" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "packLabel" TEXT NOT NULL,
    "eanBarcode" TEXT NOT NULL,
    "mrpInr" DECIMAL(10,2) NOT NULL,
    "packWeightGrams" INTEGER NOT NULL,
    "unitVolumeCc" INTEGER NOT NULL,
    "unitsPerCase" INTEGER NOT NULL DEFAULT 1,
    "hsnCode" TEXT NOT NULL,
    "gstRatePercent" DECIMAL(5,2) NOT NULL,
    "shelfLifeDays" INTEGER NOT NULL,
    "requiresColdChain" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryLedger" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "storageZoneId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "movementType" "StockMovementType" NOT NULL,
    "qtyDeltaUnits" INTEGER NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "unitCostInr" DECIMAL(10,2) NOT NULL,
    "referenceId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "supplierType" "SupplierType" NOT NULL DEFAULT 'VERIFIED_DISTRIBUTOR',
    "businessName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "fssaiNo" TEXT,
    "fssaiExpiry" TIMESTAMP(3),
    "godownAddress" TEXT NOT NULL,
    "godownLat" DECIMAL(9,6),
    "godownLng" DECIMAL(9,6),
    "servicePincodes" TEXT[],
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "onTimeRate" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "fillRate" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierKycDoc" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "docType" "SupplierDocType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "status" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierKycDoc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierCatalog" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "wholesalePriceInr" DECIMAL(10,2) NOT NULL,
    "moqUnits" INTEGER NOT NULL DEFAULT 1,
    "availableQty" INTEGER NOT NULL DEFAULT 0,
    "etaHours" INTEGER NOT NULL DEFAULT 24,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierCatalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "source" "PoSource" NOT NULL DEFAULT 'MANUAL',
    "status" "PoStatus" NOT NULL DEFAULT 'PLACED',
    "subtotalInr" DECIMAL(12,2) NOT NULL,
    "gstTotalInr" DECIMAL(12,2) NOT NULL,
    "totalAmountInr" DECIMAL(12,2) NOT NULL,
    "deliveryConfirmedShop" BOOLEAN NOT NULL DEFAULT false,
    "placedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "targetZoneId" TEXT,
    "qtyUnits" INTEGER NOT NULL,
    "unitPriceInr" DECIMAL(10,2) NOT NULL,
    "gstRatePercent" DECIMAL(5,2) NOT NULL,
    "lineTotalInr" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "creditLimit" DECIMAL(12,2) NOT NULL DEFAULT 5000,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleInvoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceType" "InvoiceType" NOT NULL,
    "paymentMode" "PaymentMode" NOT NULL,
    "subtotalInr" DECIMAL(12,2) NOT NULL,
    "gstAmountInr" DECIMAL(12,2) NOT NULL,
    "totalAmountInr" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleInvoiceItem" (
    "id" TEXT NOT NULL,
    "saleInvoiceId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "qtyUnits" INTEGER NOT NULL,
    "unitPriceInr" DECIMAL(10,2) NOT NULL,
    "gstRatePercent" DECIMAL(5,2) NOT NULL,
    "lineTotalInr" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "SaleInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "entryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accountCode" TEXT NOT NULL,
    "accountType" "AccountType" NOT NULL,
    "debitInr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "creditInr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "narration" TEXT,

    CONSTRAINT "AccountingEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "User_supplierId_idx" ON "User"("supplierId");

-- CreateIndex
CREATE INDEX "Tenant_pincode_idx" ON "Tenant"("pincode");

-- CreateIndex
CREATE INDEX "Tenant_dataOptIn_pincode_idx" ON "Tenant"("dataOptIn", "pincode");

-- CreateIndex
CREATE INDEX "StorageZone_tenantId_idx" ON "StorageZone"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE INDEX "Category_parentId_idx" ON "Category"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_eanBarcode_key" ON "ProductVariant"("eanBarcode");

-- CreateIndex
CREATE INDEX "ProductVariant_categoryId_idx" ON "ProductVariant"("categoryId");

-- CreateIndex
CREATE INDEX "ProductVariant_brand_idx" ON "ProductVariant"("brand");

-- CreateIndex
CREATE INDEX "InventoryLedger_tenantId_variantId_idx" ON "InventoryLedger"("tenantId", "variantId");

-- CreateIndex
CREATE INDEX "InventoryLedger_tenantId_storageZoneId_idx" ON "InventoryLedger"("tenantId", "storageZoneId");

-- CreateIndex
CREATE INDEX "InventoryLedger_tenantId_expiryDate_idx" ON "InventoryLedger"("tenantId", "expiryDate");

-- CreateIndex
CREATE INDEX "InventoryLedger_createdAt_idx" ON "InventoryLedger"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_phone_key" ON "Supplier"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_gstin_key" ON "Supplier"("gstin");

-- CreateIndex
CREATE INDEX "Supplier_kycStatus_idx" ON "Supplier"("kycStatus");

-- CreateIndex
CREATE INDEX "SupplierKycDoc_supplierId_idx" ON "SupplierKycDoc"("supplierId");

-- CreateIndex
CREATE INDEX "SupplierCatalog_variantId_isActive_idx" ON "SupplierCatalog"("variantId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierCatalog_supplierId_variantId_key" ON "SupplierCatalog"("supplierId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_poNumber_key" ON "PurchaseOrder"("poNumber");

-- CreateIndex
CREATE INDEX "PurchaseOrder_tenantId_status_idx" ON "PurchaseOrder"("tenantId", "status");

-- CreateIndex
CREATE INDEX "PurchaseOrder_supplierId_status_idx" ON "PurchaseOrder"("supplierId", "status");

-- CreateIndex
CREATE INDEX "PurchaseOrderItem_poId_idx" ON "PurchaseOrderItem"("poId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerAccount_tenantId_phone_key" ON "CustomerAccount"("tenantId", "phone");

-- CreateIndex
CREATE INDEX "SaleInvoice_tenantId_createdAt_idx" ON "SaleInvoice"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SaleInvoice_tenantId_invoiceNumber_key" ON "SaleInvoice"("tenantId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "SaleInvoiceItem_saleInvoiceId_idx" ON "SaleInvoiceItem"("saleInvoiceId");

-- CreateIndex
CREATE INDEX "AccountingEntry_tenantId_entryDate_idx" ON "AccountingEntry"("tenantId", "entryDate");

-- CreateIndex
CREATE INDEX "AccountingEntry_transactionId_idx" ON "AccountingEntry"("transactionId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorageZone" ADD CONSTRAINT "StorageZone_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_storageZoneId_fkey" FOREIGN KEY ("storageZoneId") REFERENCES "StorageZone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierKycDoc" ADD CONSTRAINT "SupplierKycDoc_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierCatalog" ADD CONSTRAINT "SupplierCatalog_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierCatalog" ADD CONSTRAINT "SupplierCatalog_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAccount" ADD CONSTRAINT "CustomerAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoice" ADD CONSTRAINT "SaleInvoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoice" ADD CONSTRAINT "SaleInvoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoiceItem" ADD CONSTRAINT "SaleInvoiceItem_saleInvoiceId_fkey" FOREIGN KEY ("saleInvoiceId") REFERENCES "SaleInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoiceItem" ADD CONSTRAINT "SaleInvoiceItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
