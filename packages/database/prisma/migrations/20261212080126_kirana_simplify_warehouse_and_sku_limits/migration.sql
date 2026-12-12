-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "warehouseMode" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ShopSkuConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "maxStockUnits" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSkuConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShopSkuConfig_tenantId_idx" ON "ShopSkuConfig"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "ShopSkuConfig_tenantId_variantId_key" ON "ShopSkuConfig"("tenantId", "variantId");

-- AddForeignKey
ALTER TABLE "ShopSkuConfig" ADD CONSTRAINT "ShopSkuConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopSkuConfig" ADD CONSTRAINT "ShopSkuConfig_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
