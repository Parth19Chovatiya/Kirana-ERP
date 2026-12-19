import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountType,
  PaymentMode,
  Prisma,
  ShopKycDocType,
  ShopKycTier,
  StockMovementType,
  StorageZoneType,
  TaxProfile,
} from '@kirana-erp/database';
import {
  calculateInvoiceTotals,
  calculateLineTaxPaise,
  CreateStorageZoneDto,
  evaluateZoneCapacity,
  getExpiryBadge,
  inrToPaise,
  ManualGrnDto,
  paiseToInrString,
  PosBillDto,
  ShopOnboardingDto,
  StorageZoneTypeValue,
  TaxProfileValue,
  UpdateSkuMaxStockDto,
  validateColdChainCompatibility,
  WeeklyStockCountDto,
} from '@kirana-erp/shared';
import { PrismaService } from '../prisma/prisma.service';

type DbTx = Prisma.TransactionClient;

interface PositiveBatch {
  storageZoneId: string;
  storageZoneName: string;
  zoneType: StorageZoneType;
  variantId: string;
  batchNumber: string;
  expiryDate: Date | null;
  qtyUnits: number;
  unitCostInr: string;
  firstCreatedAt: Date;
}

@Injectable()
export class ShopService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private assertTenantId(tenantId: string | null): string {
    if (!tenantId) {
      throw new ForbiddenException('Shop tenant scope is required');
    }
    return tenantId;
  }

  private async lockTenantZones(
    tx: DbTx,
    tenantId: string,
    zoneId?: string,
  ): Promise<void> {
    if (zoneId) {
      await tx.$executeRaw`
        SELECT id FROM "StorageZone"
        WHERE id = ${zoneId} AND "tenantId" = ${tenantId}
        FOR UPDATE
      `;
    } else {
      await tx.$executeRaw`
        SELECT id FROM "StorageZone"
        WHERE "tenantId" = ${tenantId}
        FOR UPDATE
      `;
    }
  }

  private async computeZonesWithCapacity(tx: DbTx, tenantId: string) {
    const zones = await tx.storageZone.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    });

    const grouped = await tx.inventoryLedger.groupBy({
      by: ['storageZoneId', 'variantId'],
      where: { tenantId },
      _sum: { qtyDeltaUnits: true },
    });

    const variantIds = Array.from(new Set(grouped.map((g) => g.variantId)));
    const variants = variantIds.length
      ? await tx.productVariant.findMany({
          where: { id: { in: variantIds } },
          select: { id: true, unitVolumeCc: true, packWeightGrams: true },
        })
      : [];
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    const usageByZone = new Map<
      string,
      { volumeCc: number; weightGrams: number; totalUnits: number }
    >();

    for (const row of grouped) {
      const qty = Math.max(0, row._sum.qtyDeltaUnits ?? 0);
      if (qty <= 0) continue;
      const variant = variantMap.get(row.variantId);
      if (!variant) continue;

      const acc = usageByZone.get(row.storageZoneId) ?? {
        volumeCc: 0,
        weightGrams: 0,
        totalUnits: 0,
      };
      acc.volumeCc += qty * variant.unitVolumeCc;
      acc.weightGrams += qty * variant.packWeightGrams;
      acc.totalUnits += qty;
      usageByZone.set(row.storageZoneId, acc);
    }

    return zones.map((zone) => {
      const usage = usageByZone.get(zone.id) ?? {
        volumeCc: 0,
        weightGrams: 0,
        totalUnits: 0,
      };
      const capacity = evaluateZoneCapacity({
        maxVolumeCc: zone.maxVolumeCc,
        maxWeightGrams: zone.maxWeightGrams,
        currentVolumeCc: usage.volumeCc,
        currentWeightGrams: usage.weightGrams,
      });

      return {
        ...zone,
        currentVolumeCc: usage.volumeCc,
        currentWeightGrams: usage.weightGrams,
        totalUnits: usage.totalUnits,
        volumePercent: capacity.volumePercent,
        weightPercent: capacity.weightPercent,
        maxUtilizationPercent: capacity.maxUtilizationPercent,
        remainingVolumeCc: capacity.remainingVolumeCc,
        remainingWeightGrams: capacity.remainingWeightGrams,
        status: capacity.status,
        warningMessage: capacity.warningMessage,
      };
    });
  }

  private async getPositiveBatchesFefo(
    tx: DbTx,
    tenantId: string,
    filter?: { variantId?: string; storageZoneId?: string },
  ): Promise<PositiveBatch[]> {
    const grouped = await tx.inventoryLedger.groupBy({
      by: ['storageZoneId', 'variantId', 'batchNumber', 'expiryDate'],
      where: {
        tenantId,
        ...(filter?.variantId ? { variantId: filter.variantId } : {}),
        ...(filter?.storageZoneId ? { storageZoneId: filter.storageZoneId } : {}),
      },
      _sum: { qtyDeltaUnits: true },
      _min: { createdAt: true },
      _max: { unitCostInr: true },
    });

    const positiveRows = grouped.filter((g) => (g._sum.qtyDeltaUnits ?? 0) > 0);
    if (positiveRows.length === 0) return [];

    const zones = await tx.storageZone.findMany({
      where: { tenantId },
      select: { id: true, name: true, zoneType: true },
    });
    const zoneMap = new Map(zones.map((z) => [z.id, z]));

    const batches: PositiveBatch[] = positiveRows.map((row) => {
      const zone = zoneMap.get(row.storageZoneId);
      return {
        storageZoneId: row.storageZoneId,
        storageZoneName: zone?.name ?? 'Unknown Zone',
        zoneType: zone?.zoneType ?? StorageZoneType.AMBIENT_RACK,
        variantId: row.variantId,
        batchNumber: row.batchNumber,
        expiryDate: row.expiryDate,
        qtyUnits: row._sum.qtyDeltaUnits ?? 0,
        unitCostInr: row._max.unitCostInr?.toString() ?? '0.00',
        firstCreatedAt: row._min.createdAt ?? new Date(0),
      };
    });

    // FEFO sorting: earliest expiryDate first (nulls last), then FIFO by creation timestamp.
    batches.sort((a, b) => {
      const aExp = a.expiryDate ? a.expiryDate.getTime() : Number.POSITIVE_INFINITY;
      const bExp = b.expiryDate ? b.expiryDate.getTime() : Number.POSITIVE_INFINITY;
      if (aExp !== bExp) return aExp - bExp;
      return a.firstCreatedAt.getTime() - b.firstCreatedAt.getTime();
    });

    return batches;
  }

  private async deductBatchesFefo(
    tx: DbTx,
    tenantId: string,
    requests: Array<{
      variantId: string;
      variantLabel: string;
      qtyToDeduct: number;
      storageZoneId?: string;
      movementType: StockMovementType;
      referenceId?: string;
      notes?: string;
    }>,
  ) {
    const createdLedgerRows = [];

    for (const req of requests) {
      if (req.qtyToDeduct <= 0) continue;

      const batches = await this.getPositiveBatchesFefo(tx, tenantId, {
        variantId: req.variantId,
        storageZoneId: req.storageZoneId,
      });

      const available = batches.reduce((sum, b) => sum + b.qtyUnits, 0);
      if (available < req.qtyToDeduct) {
        throw new BadRequestException(
          `Insufficient stock for ${req.variantLabel}: requested ${req.qtyToDeduct}, available ${available}`,
        );
      }

      let remaining = req.qtyToDeduct;
      for (const batch of batches) {
        if (remaining <= 0) break;
        const take = Math.min(batch.qtyUnits, remaining);
        remaining -= take;

        const row = await tx.inventoryLedger.create({
          data: {
            tenantId,
            storageZoneId: batch.storageZoneId,
            variantId: req.variantId,
            movementType: req.movementType,
            qtyDeltaUnits: -take,
            batchNumber: batch.batchNumber,
            expiryDate: batch.expiryDate,
            unitCostInr: batch.unitCostInr,
            referenceId: req.referenceId ?? null,
            notes: req.notes ?? null,
          },
        });
        createdLedgerRows.push(row);
      }
    }

    return createdLedgerRows;
  }

  private getIstDayRangeUtc(now: Date = new Date()): {
    startUtc: Date;
    endUtc: Date;
  } {
    const istDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    return {
      startUtc: new Date(`${istDateStr}T00:00:00.000+05:30`),
      endUtc: new Date(`${istDateStr}T23:59:59.999+05:30`),
    };
  }

  private getIstHour(date: Date): number {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(date);
    return Number(hourStr) % 24;
  }

  private formatIstHourLabel(hour: number): string {
    const normalized = ((hour % 24) + 24) % 24;
    const hour12 = normalized === 0 ? 12 : normalized > 12 ? normalized - 12 : normalized;
    const suffix = normalized >= 12 ? 'PM' : 'AM';
    return `${hour12} ${suffix}`;
  }

  async getProfile(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!tenant) {
      throw new NotFoundException('Shop tenant not found');
    }

    const { startUtc: todayStartUtc, endUtc: todayEndUtc } =
      this.getIstDayRangeUtc();

    const [
      zones,
      todaysInvoices,
      todaysSaleDebits,
      udhaarInvoices,
      batches,
      skuConfigs,
      ledgerVariants,
    ] = await Promise.all([
      this.computeZonesWithCapacity(this.prisma, tenantId),
      this.prisma.saleInvoice.findMany({
        where: {
          tenantId,
          createdAt: { gte: todayStartUtc, lte: todayEndUtc },
        },
        select: { totalAmountInr: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.accountingEntry.findMany({
        where: {
          tenantId,
          referenceType: 'SALE',
          entryDate: { gte: todayStartUtc, lte: todayEndUtc },
          debitInr: { gt: 0 },
        },
        select: { accountCode: true, debitInr: true },
      }),
      this.prisma.saleInvoice.findMany({
        where: { tenantId, paymentMode: PaymentMode.UDHAAR },
        select: { totalAmountInr: true, customerId: true },
      }),
      this.getPositiveBatchesFefo(this.prisma, tenantId),
      this.prisma.shopSkuConfig.findMany({
        where: { tenantId },
        select: { variantId: true, maxStockUnits: true },
      }),
      this.prisma.inventoryLedger.groupBy({
        by: ['variantId'],
        where: { tenantId },
        _sum: { qtyDeltaUnits: true },
      }),
    ]);

    const todaysSalesPaise = todaysInvoices.reduce(
      (sum, inv) => sum + inrToPaise(inv.totalAmountInr.toString()),
      0,
    );

    let cashSalesPaise = 0;
    let upiSalesPaise = 0;
    let cardSalesPaise = 0;
    let udhaarSalesPaise = 0;

    for (const entry of todaysSaleDebits) {
      const amountPaise = inrToPaise(entry.debitInr.toString());
      if (entry.accountCode === '1001_CASH') {
        cashSalesPaise += amountPaise;
      } else if (entry.accountCode === '1002_BANK_UPI') {
        upiSalesPaise += amountPaise;
      } else if (entry.accountCode === '1003_BANK_CARD') {
        cardSalesPaise += amountPaise;
      } else if (entry.accountCode === '1200_UDHAAR') {
        udhaarSalesPaise += amountPaise;
      }
    }

    const hourlyMap = new Map<
      number,
      { totalPaise: number; billsCount: number }
    >();
    for (const inv of todaysInvoices) {
      const hour = this.getIstHour(inv.createdAt);
      const current = hourlyMap.get(hour) ?? { totalPaise: 0, billsCount: 0 };
      current.totalPaise += inrToPaise(inv.totalAmountInr.toString());
      current.billsCount += 1;
      hourlyMap.set(hour, current);
    }

    const hourlySales = Array.from(hourlyMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([hour, stats]) => ({
        hour,
        hourLabel: this.formatIstHourLabel(hour),
        totalInr: paiseToInrString(stats.totalPaise),
        billsCount: stats.billsCount,
      }));

    const pendingUdhaarPaise = udhaarInvoices.reduce(
      (sum, inv) => sum + inrToPaise(inv.totalAmountInr.toString()),
      0,
    );
    const udhaarCustomerCount = new Set(
      udhaarInvoices.map((u) => u.customerId).filter(Boolean),
    ).size;

    const expiringSoonCount = batches.filter((b) => {
      const badge = getExpiryBadge(b.expiryDate);
      return (
        badge.level === 'EXPIRED' ||
        badge.level === 'CRITICAL_48H' ||
        badge.level === 'WARNING_7D'
      );
    }).length;

    const stockByVariant = new Map(
      ledgerVariants.map((l) => [l.variantId, Math.max(0, l._sum.qtyDeltaUnits ?? 0)]),
    );
    const maxByVariant = new Map(
      skuConfigs.map((c) => [c.variantId, c.maxStockUnits]),
    );
    const trackedVariantIds = new Set([
      ...stockByVariant.keys(),
      ...maxByVariant.keys(),
    ]);

    let lowStockCount = 0;
    for (const vId of trackedVariantIds) {
      const stock = stockByVariant.get(vId) ?? 0;
      const maxUnits = maxByVariant.get(vId) ?? null;
      const threshold = maxUnits
        ? Math.max(5, Math.floor(maxUnits * 0.25))
        : 10;
      if (stock <= threshold) {
        lowStockCount++;
      }
    }

    return {
      tenant,
      dailySummary: {
        todaysSalesInr: paiseToInrString(todaysSalesPaise),
        todaysBillsCount: todaysInvoices.length,
        cashSalesInr: paiseToInrString(cashSalesPaise),
        upiSalesInr: paiseToInrString(upiSalesPaise),
        cardSalesInr: paiseToInrString(cardSalesPaise),
        udhaarSalesInr: paiseToInrString(udhaarSalesPaise),
        hourlySales,
        lowStockCount,
        expiringSoonCount,
        pendingUdhaarInr: paiseToInrString(pendingUdhaarPaise),
        udhaarCustomerCount,
      },
      zonesSummary: {
        totalZones: zones.length,
        warningZones: zones.filter((z) => z.status === 'WARNING').length,
        blockedZones: zones.filter((z) => z.status === 'BLOCKED').length,
      },
    };
  }

  async updateOnboarding(rawTenantId: string | null, dto: ShopOnboardingDto) {
    const tenantId = this.assertTenantId(rawTenantId);
    const existing = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });
    if (!existing) {
      throw new NotFoundException('Shop tenant not found');
    }

    const cleanGstin =
      dto.gstin && dto.gstin.trim().length > 0
        ? dto.gstin.trim().toUpperCase()
        : null;

    const nextKycDocType =
      dto.kycDocType !== undefined ? dto.kycDocType : existing.kycDocType;
    const nextKycDocUrl =
      dto.kycDocUrl !== undefined ? dto.kycDocUrl : existing.kycDocUrl;
    const nextShopfrontUrl =
      dto.shopfrontPhotoUrl !== undefined
        ? dto.shopfrontPhotoUrl
        : existing.shopfrontPhotoUrl;

    let nextKycTier = existing.kycTier;
    if (dto.taxProfile === 'REGULAR_GST' && cleanGstin) {
      nextKycTier = ShopKycTier.GST_VERIFIED;
    } else if (nextKycDocType && nextKycDocUrl && nextShopfrontUrl) {
      nextKycTier = ShopKycTier.SHOP_VERIFIED;
    } else if (existing.kycTier === ShopKycTier.GST_VERIFIED && dto.taxProfile !== 'REGULAR_GST') {
      nextKycTier =
        nextKycDocType && nextKycDocUrl && nextShopfrontUrl
          ? ShopKycTier.SHOP_VERIFIED
          : ShopKycTier.BASIC_UNVERIFIED;
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(dto.shopName !== undefined ? { shopName: dto.shopName } : {}),
        ...(dto.ownerName !== undefined ? { ownerName: dto.ownerName } : {}),
        ...(dto.addressLine !== undefined ? { addressLine: dto.addressLine } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
        ...(dto.city !== undefined ? { city: dto.city } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.lat !== undefined ? { lat: dto.lat !== null ? dto.lat.toFixed(6) : null } : {}),
        ...(dto.lng !== undefined ? { lng: dto.lng !== null ? dto.lng.toFixed(6) : null } : {}),
        kycDocType: nextKycDocType as ShopKycDocType | null,
        kycDocUrl: nextKycDocUrl,
        shopfrontPhotoUrl: nextShopfrontUrl,
        kycTier: nextKycTier,
        taxProfile: dto.taxProfile as TaxProfile,
        gstin: cleanGstin,
        ...(dto.budgetCapInr !== undefined
          ? { budgetCapInr: dto.budgetCapInr.toFixed(2) }
          : {}),
        ...(dto.warehouseMode !== undefined
          ? { warehouseMode: dto.warehouseMode }
          : {}),
        dataOptIn: dto.dataOptIn,
        dataOptInAt: dto.dataOptIn
          ? existing.dataOptInAt ?? new Date()
          : null,
      },
    });

    return { tenant: updated };
  }

  async getZones(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);
    const zones = await this.computeZonesWithCapacity(this.prisma, tenantId);
    return { zones };
  }

  async createZone(rawTenantId: string | null, dto: CreateStorageZoneDto) {
    const tenantId = this.assertTenantId(rawTenantId);
    const zone = await this.prisma.storageZone.create({
      data: {
        tenantId,
        name: dto.name,
        zoneType: dto.zoneType as StorageZoneType,
        maxVolumeCc: dto.maxVolumeCc,
        maxWeightGrams: dto.maxWeightGrams,
        tempMinC: dto.tempMinC ?? null,
        tempMaxC: dto.tempMaxC ?? null,
      },
    });

    return { zone };
  }

  async getCatalog(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);

    const [categories, variants, batches, skuConfigs] = await Promise.all([
      this.prisma.category.findMany({
        orderBy: { name: 'asc' },
      }),
      this.prisma.productVariant.findMany({
        include: { category: true },
        orderBy: [{ brand: 'asc' }, { productName: 'asc' }, { mrpInr: 'asc' }],
      }),
      this.getPositiveBatchesFefo(this.prisma, tenantId),
      this.prisma.shopSkuConfig.findMany({
        where: { tenantId },
        select: { variantId: true, maxStockUnits: true },
      }),
    ]);

    const maxStockMap = new Map(
      skuConfigs.map((c) => [c.variantId, c.maxStockUnits]),
    );

    const batchesByVariant = new Map<string, PositiveBatch[]>();
    for (const batch of batches) {
      const list = batchesByVariant.get(batch.variantId) ?? [];
      list.push(batch);
      batchesByVariant.set(batch.variantId, list);
    }

    const enrichedVariants = variants.map((v) => {
      const vBatches = batchesByVariant.get(v.id) ?? [];
      const totalStockUnits = vBatches.reduce((sum, b) => sum + b.qtyUnits, 0);
      const maxStockUnits = maxStockMap.get(v.id) ?? null;
      const lowThreshold = maxStockUnits
        ? Math.max(5, Math.floor(maxStockUnits * 0.25))
        : 10;
      const isLowStock =
        (vBatches.length > 0 || maxStockUnits !== null) &&
        totalStockUnits <= lowThreshold;
      const earliestExpiry = vBatches[0]?.expiryDate ?? null;
      const expiryBadge =
        vBatches.length > 0 ? getExpiryBadge(earliestExpiry) : null;

      return {
        ...v,
        mrpInr: paiseToInrString(inrToPaise(v.mrpInr.toString())),
        gstRatePercent: v.gstRatePercent.toString(),
        totalStockUnits,
        maxStockUnits,
        isLowStock,
        batches: vBatches.map((b) => ({
          ...b,
          expiryBadge: getExpiryBadge(b.expiryDate),
        })),
        expiryBadge,
      };
    });

    const roots = categories.filter((c) => !c.parentId);
    const tree = roots.map((root) => {
      const childCats = categories.filter((c) => c.parentId === root.id);
      return {
        ...root,
        categories: childCats.map((cat) => {
          const catVariants = enrichedVariants.filter(
            (v) => v.categoryId === cat.id,
          );
          const brandMap = new Map<string, typeof catVariants>();
          for (const variant of catVariants) {
            const existing = brandMap.get(variant.brand) ?? [];
            existing.push(variant);
            brandMap.set(variant.brand, existing);
          }

          return {
            ...cat,
            brands: Array.from(brandMap.entries()).map(([brand, bVariants]) => ({
              brand,
              variants: bVariants,
            })),
          };
        }),
      };
    });

    return {
      tree,
      variants: enrichedVariants,
    };
  }

  async getInventory(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);

    const [batches, zones, variants] = await Promise.all([
      this.getPositiveBatchesFefo(this.prisma, tenantId),
      this.computeZonesWithCapacity(this.prisma, tenantId),
      this.prisma.productVariant.findMany({
        include: { category: true },
      }),
    ]);

    const variantMap = new Map(variants.map((v) => [v.id, v]));

    const items = batches.map((batch) => {
      const variant = variantMap.get(batch.variantId);
      const expiryBadge = getExpiryBadge(batch.expiryDate);
      return {
        ...batch,
        brand: variant?.brand ?? '',
        productName: variant?.productName ?? '',
        packLabel: variant?.packLabel ?? '',
        categoryName: variant?.category.name ?? '',
        requiresColdChain: variant?.requiresColdChain ?? false,
        mrpInr: variant?.mrpInr.toString() ?? '0.00',
        gstRatePercent: variant?.gstRatePercent.toString() ?? '0.00',
        expiryBadge,
      };
    });

    const alerts = items.filter(
      (i) =>
        i.expiryBadge.level === 'EXPIRED' ||
        i.expiryBadge.level === 'CRITICAL_48H' ||
        i.expiryBadge.level === 'WARNING_7D',
    );

    return {
      batches: items,
      alerts,
      zones,
    };
  }

  async updateSkuMaxStock(
    rawTenantId: string | null,
    variantId: string,
    dto: UpdateSkuMaxStockDto,
  ) {
    const tenantId = this.assertTenantId(rawTenantId);
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
    });
    if (!variant) {
      throw new NotFoundException('Product variant not found');
    }

    const config = await this.prisma.shopSkuConfig.upsert({
      where: {
        tenantId_variantId: {
          tenantId,
          variantId,
        },
      },
      update: { maxStockUnits: dto.maxStockUnits },
      create: {
        tenantId,
        variantId,
        maxStockUnits: dto.maxStockUnits,
      },
    });

    return { config };
  }

  private getIstDateCompact(now: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(now)
      .replace(/-/g, '');
  }

  private async resolveOrCreateGrnZone(
    tx: DbTx,
    tenantId: string,
    requiresColdChain: boolean,
    requestedZoneId?: string | null,
    warehouseMode?: boolean,
  ) {
    const cleanId = requestedZoneId?.trim() ?? '';
    if (cleanId.length > 0) {
      const explicitZone = await tx.storageZone.findFirst({
        where: { id: cleanId, tenantId },
      });
      if (explicitZone) {
        return explicitZone;
      }
      if (warehouseMode) {
        throw new NotFoundException('Storage zone not found for this shop');
      }
    }

    const existingZones = await tx.storageZone.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    });

    if (requiresColdChain) {
      const cold = existingZones.find(
        (z) =>
          z.zoneType === StorageZoneType.COLD_COOLER ||
          z.zoneType === StorageZoneType.FREEZER,
      );
      if (cold) return cold;

      return tx.storageZone.create({
        data: {
          tenantId,
          name: 'Fridge / Cooler',
          zoneType: StorageZoneType.COLD_COOLER,
          maxVolumeCc: 320000,
          maxWeightGrams: 120000,
          tempMinC: 2,
          tempMaxC: 6,
        },
      });
    }

    const ambient =
      existingZones.find((z) => z.zoneType === StorageZoneType.AMBIENT_RACK) ??
      existingZones.find((z) => z.zoneType === StorageZoneType.GODOWN_FLOOR) ??
      existingZones[0];
    if (ambient) return ambient;

    return tx.storageZone.create({
      data: {
        tenantId,
        name: 'Main Shop',
        zoneType: StorageZoneType.AMBIENT_RACK,
        maxVolumeCc: 3000000,
        maxWeightGrams: 1000000,
      },
    });
  }

  async createGrn(rawTenantId: string | null, dto: ManualGrnDto) {
    const tenantId = this.assertTenantId(rawTenantId);

    return this.prisma.$transaction(async (tx) => {
      const [tenant, variant] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.productVariant.findUnique({
          where: { id: dto.variantId },
        }),
      ]);

      if (!tenant) {
        throw new NotFoundException('Shop tenant not found');
      }
      if (!variant) {
        throw new NotFoundException('Product variant not found');
      }

      const zone = await this.resolveOrCreateGrnZone(
        tx,
        tenantId,
        variant.requiresColdChain,
        dto.storageZoneId,
        tenant.warehouseMode,
      );

      await this.lockTenantZones(tx, tenantId, zone.id);

      const zonesWithCapacity = await this.computeZonesWithCapacity(tx, tenantId);
      const currentZone = zonesWithCapacity.find((z) => z.id === zone.id);
      const currentVolumeCc = currentZone?.currentVolumeCc ?? 0;
      const currentWeightGrams = currentZone?.currentWeightGrams ?? 0;

      const addVolumeCc = dto.qtyUnits * variant.unitVolumeCc;
      const addWeightGrams = dto.qtyUnits * variant.packWeightGrams;

      const capacityResult = evaluateZoneCapacity({
        maxVolumeCc: zone.maxVolumeCc,
        maxWeightGrams: zone.maxWeightGrams,
        currentVolumeCc,
        currentWeightGrams,
        addVolumeCc,
        addWeightGrams,
      });

      let infoNote: string | null = null;

      if (variant.requiresColdChain) {
        const hasColdZone = zonesWithCapacity.some(
          (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
        );
        const coldChainCheck = validateColdChainCompatibility(
          true,
          zone.zoneType as StorageZoneTypeValue,
        );

        let coldWarning: string | null = null;
        if (!hasColdZone) {
          coldWarning =
            'No Fridge / Cooler is configured for this shop. Cold-chain items may spoil without refrigeration.';
        } else if (!coldChainCheck.valid) {
          coldWarning = `Cold-chain item selected for ${zone.name} (ambient). Store in Fridge / Cooler instead, or confirm to add anyway.`;
        } else if (capacityResult.status === 'BLOCKED') {
          coldWarning = `Fridge / Cooler capacity exceeded (${(capacityResult.nextVolumeCc / 1000).toFixed(1)}/${(zone.maxVolumeCc / 1000).toFixed(1)} L • ${(capacityResult.nextWeightGrams / 1000).toFixed(1)}/${(zone.maxWeightGrams / 1000).toFixed(1)} kg). Confirm to add anyway?`;
        }

        if (coldWarning && !dto.confirmOverride) {
          return {
            requiresConfirmation: true,
            warningMessage: coldWarning,
            ledgerEntry: null,
            capacity: capacityResult,
          };
        }
        infoNote = coldWarning ?? (tenant.warehouseMode ? capacityResult.warningMessage : null);
      } else if (tenant.warehouseMode && capacityResult.status !== 'OK') {
        // Never hard-block ambient stock; show at most a non-blocking info note when Warehouse Mode is on.
        infoNote = capacityResult.blockReason ?? capacityResult.warningMessage;
      }

      let parsedExpiry: Date | null = null;
      const rawExp = dto.expiryDate?.trim() ?? '';
      if (rawExp.length > 0) {
        parsedExpiry = /^\d{4}-\d{2}-\d{2}$/.test(rawExp)
          ? new Date(`${rawExp}T12:00:00.000+05:30`)
          : new Date(rawExp);
        if (Number.isNaN(parsedExpiry.getTime())) {
          throw new BadRequestException('Invalid expiry date');
        }
      } else {
        parsedExpiry = new Date(
          Date.now() + variant.shelfLifeDays * 24 * 60 * 60 * 1000,
        );
      }

      const rawBatch = dto.batchNumber?.trim() ?? '';
      const resolvedBatch =
        rawBatch.length > 0
          ? rawBatch
          : `BATCH-${this.getIstDateCompact()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

      const rawUnitCost = dto.unitCostInr?.trim() ?? '';
      const unitCostPaise =
        rawUnitCost.length > 0
          ? inrToPaise(rawUnitCost)
          : Math.max(
              100,
              Math.round((inrToPaise(variant.mrpInr.toString()) * 85) / 100),
            );
      const totalCostPaise = unitCostPaise * dto.qtyUnits;
      const totalCostStr = paiseToInrString(totalCostPaise);
      const unitCostStr = paiseToInrString(unitCostPaise);

      const ledgerEntry = await tx.inventoryLedger.create({
        data: {
          tenantId,
          storageZoneId: zone.id,
          variantId: variant.id,
          movementType: StockMovementType.INWARD_GRN,
          qtyDeltaUnits: dto.qtyUnits,
          batchNumber: resolvedBatch,
          expiryDate: parsedExpiry,
          unitCostInr: unitCostStr,
          notes:
            dto.notes ??
            `Manual Inward GRN: ${variant.productName} ${variant.packLabel} x ${dto.qtyUnits}`,
        },
      });

      const txId = `tx-grn-${ledgerEntry.id}`;
      await tx.accountingEntry.createMany({
        data: [
          {
            tenantId,
            transactionId: txId,
            accountCode: '1400_INVENTORY',
            accountType: AccountType.ASSET,
            debitInr: totalCostStr,
            creditInr: '0.00',
            referenceType: 'GRN',
            referenceId: ledgerEntry.id,
            narration: `Inward GRN ${variant.productName} (${dto.qtyUnits} units)`,
          },
          {
            tenantId,
            transactionId: txId,
            accountCode: '2100_AP',
            accountType: AccountType.LIABILITY,
            debitInr: '0.00',
            creditInr: totalCostStr,
            referenceType: 'GRN',
            referenceId: ledgerEntry.id,
            narration: `Inward GRN payable (${resolvedBatch})`,
          },
        ],
      });

      return {
        requiresConfirmation: false,
        ledgerEntry,
        capacity: capacityResult,
        warningMessage: infoNote,
      };
    });
  }

  async getCustomers(rawTenantId: string | null, query?: string) {
    const tenantId = this.assertTenantId(rawTenantId);

    const customers = await this.prisma.customerAccount.findMany({
      where: {
        tenantId,
        ...(query && query.trim().length > 0
          ? {
              OR: [
                { customerName: { contains: query.trim(), mode: 'insensitive' } },
                { phone: { contains: query.trim() } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    const udhaarTotals = await this.prisma.saleInvoice.groupBy({
      by: ['customerId'],
      where: {
        tenantId,
        paymentMode: PaymentMode.UDHAAR,
        customerId: { not: null },
      },
      _sum: { totalAmountInr: true },
    });

    const udhaarMap = new Map(
      udhaarTotals
        .filter((r) => r.customerId)
        .map((r) => [r.customerId as string, r._sum.totalAmountInr?.toString() ?? '0.00']),
    );

    return {
      customers: customers.map((c) => ({
        ...c,
        creditLimit: paiseToInrString(inrToPaise(c.creditLimit.toString())),
        udhaarBalanceInr: paiseToInrString(
          inrToPaise(udhaarMap.get(c.id) ?? '0.00'),
        ),
      })),
    };
  }

  async createCustomer(
    rawTenantId: string | null,
    input: { customerName: string; phone: string; creditLimit?: number },
  ) {
    const tenantId = this.assertTenantId(rawTenantId);
    const cleanPhone = input.phone.trim();
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      throw new BadRequestException('Enter a valid 10-digit Indian mobile number');
    }

    const customer = await this.prisma.customerAccount.upsert({
      where: {
        tenantId_phone: {
          tenantId,
          phone: cleanPhone,
        },
      },
      update: {
        customerName: input.customerName.trim(),
        ...(input.creditLimit !== undefined
          ? { creditLimit: input.creditLimit.toFixed(2) }
          : {}),
      },
      create: {
        tenantId,
        customerName: input.customerName.trim(),
        phone: cleanPhone,
        creditLimit: (input.creditLimit ?? 5000).toFixed(2),
      },
    });

    return {
      customer: {
        ...customer,
        creditLimit: customer.creditLimit.toString(),
      },
    };
  }

  async createPosBill(rawTenantId: string | null, dto: PosBillDto) {
    const tenantId = this.assertTenantId(rawTenantId);

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) {
        throw new NotFoundException('Shop tenant not found');
      }

      // Lock all tenant storage zones to serialize concurrent FEFO deductions safely.
      await this.lockTenantZones(tx, tenantId);

      let resolvedCustomerId: string | null = null;
      let resolvedCustomer: { id: string; customerName: string; phone: string } | null =
        null;

      if (dto.paymentMode === 'UDHAAR') {
        if (dto.customerPhone && dto.customerPhone.trim().length > 0) {
          const phone = dto.customerPhone.trim();
          const existingCust = await tx.customerAccount.findUnique({
            where: { tenantId_phone: { tenantId, phone } },
          });
          if (existingCust) {
            resolvedCustomerId = existingCust.id;
            resolvedCustomer = {
              id: existingCust.id,
              customerName: existingCust.customerName,
              phone: existingCust.phone,
            };
          } else {
            if (!dto.customerName || dto.customerName.trim().length < 2) {
              throw new BadRequestException(
                'Customer name and valid 10-digit phone are required for Udhaar billing',
              );
            }
            const createdCust = await tx.customerAccount.create({
              data: {
                tenantId,
                customerName: dto.customerName.trim(),
                phone,
              },
            });
            resolvedCustomerId = createdCust.id;
            resolvedCustomer = {
              id: createdCust.id,
              customerName: createdCust.customerName,
              phone: createdCust.phone,
            };
          }
        } else {
          throw new BadRequestException(
            'Select or create an Udhaar customer before completing an Udhaar bill',
          );
        }
      }

      const variantIds = Array.from(new Set(dto.items.map((i) => i.variantId)));
      const variants = await tx.productVariant.findMany({
        where: { id: { in: variantIds } },
      });
      const variantMap = new Map(variants.map((v) => [v.id, v]));

      // Merge duplicate variant lines in cart so stock sufficiency & invoice items stay clean.
      const mergedItemsMap = new Map<
        string,
        { variantId: string; qtyUnits: number; customPrice?: string }
      >();
      for (const item of dto.items) {
        if (!variantMap.has(item.variantId)) {
          throw new NotFoundException(`Product variant ${item.variantId} not found`);
        }
        const existing = mergedItemsMap.get(item.variantId);
        if (existing) {
          existing.qtyUnits += item.qtyUnits;
        } else {
          mergedItemsMap.set(item.variantId, {
            variantId: item.variantId,
            qtyUnits: item.qtyUnits,
            customPrice: item.unitPriceInr,
          });
        }
      }
      const mergedItems = Array.from(mergedItemsMap.values());

      const taxInputLines = mergedItems.map((item) => {
        const variant = variantMap.get(item.variantId)!;
        const unitPriceStr = item.customPrice ?? variant.mrpInr.toString();
        return {
          qtyUnits: item.qtyUnits,
          unitPricePaise: inrToPaise(unitPriceStr),
          gstRatePercent: Number(variant.gstRatePercent.toString()),
        };
      });

      const totals = calculateInvoiceTotals(
        taxInputLines,
        tenant.taxProfile as TaxProfileValue,
      );

      const dateTag = new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
      const existingCount = await tx.saleInvoice.count({ where: { tenantId } });
      const prefix =
        totals.invoiceType === 'CASH_MEMO'
          ? 'CM'
          : totals.invoiceType === 'BILL_OF_SUPPLY'
            ? 'BOS'
            : 'INV';
      const invoiceNumber = `${prefix}-${dateTag}-${String(existingCount + 1).padStart(4, '0')}`;

      const saleInvoice = await tx.saleInvoice.create({
        data: {
          tenantId,
          customerId: resolvedCustomerId,
          invoiceNumber,
          invoiceType: totals.invoiceType,
          paymentMode: dto.paymentMode as PaymentMode,
          subtotalInr: paiseToInrString(totals.subtotalPaise),
          gstAmountInr: paiseToInrString(totals.gstAmountPaise),
          totalAmountInr: paiseToInrString(totals.totalAmountPaise),
          items: {
            create: mergedItems.map((item, idx) => {
              const line = totals.lines[idx];
              return {
                variantId: item.variantId,
                qtyUnits: line.qtyUnits,
                unitPriceInr: paiseToInrString(line.unitPricePaise),
                gstRatePercent: line.effectiveGstRatePercent.toFixed(2),
                lineTotalInr: paiseToInrString(line.lineTotalPaise),
              };
            }),
          },
        },
        include: {
          items: {
            include: { variant: true },
          },
          customer: true,
        },
      });

      // Append-only FEFO inventory deductions inside the same transaction.
      const ledgerRows = await this.deductBatchesFefo(
        tx,
        tenantId,
        mergedItems.map((item) => {
          const variant = variantMap.get(item.variantId)!;
          return {
            variantId: item.variantId,
            variantLabel: `${variant.productName} ${variant.packLabel}`,
            qtyToDeduct: item.qtyUnits,
            movementType: StockMovementType.POS_SALE,
            referenceId: saleInvoice.id,
            notes: `POS ${invoiceNumber}: ${variant.productName} ${variant.packLabel} x ${item.qtyUnits}`,
          };
        }),
      );

      // Balanced double-entry accounting rows (sum(debit) == sum(credit)).
      const txId = `tx-sale-${saleInvoice.id}`;
      const acctRows: Prisma.AccountingEntryCreateManyInput[] = [];

      if (dto.paymentMode === 'SPLIT' && (dto.splitCashInr || dto.splitUpiInr)) {
        const cashPaise = inrToPaise(dto.splitCashInr ?? '0');
        const upiPaise =
          dto.splitUpiInr !== undefined
            ? inrToPaise(dto.splitUpiInr)
            : totals.totalAmountPaise - cashPaise;
        if (cashPaise < 0 || upiPaise < 0 || cashPaise + upiPaise !== totals.totalAmountPaise) {
          throw new BadRequestException(
            `Split cash + UPI/card amounts must equal total payable (₹${paiseToInrString(totals.totalAmountPaise)})`,
          );
        }
        if (cashPaise > 0) {
          acctRows.push({
            tenantId,
            transactionId: txId,
            accountCode: '1001_CASH',
            accountType: AccountType.ASSET,
            debitInr: paiseToInrString(cashPaise),
            creditInr: '0.00',
            referenceType: 'SALE',
            referenceId: saleInvoice.id,
            narration: `POS ${invoiceNumber} (SPLIT Cash)`,
          });
        }
        if (upiPaise > 0) {
          acctRows.push({
            tenantId,
            transactionId: txId,
            accountCode: '1002_BANK_UPI',
            accountType: AccountType.ASSET,
            debitInr: paiseToInrString(upiPaise),
            creditInr: '0.00',
            referenceType: 'SALE',
            referenceId: saleInvoice.id,
            narration: `POS ${invoiceNumber} (SPLIT UPI/Card)`,
          });
        }
      } else {
        const debitAccountCode =
          dto.paymentMode === 'UDHAAR'
            ? '1200_UDHAAR'
            : dto.paymentMode === 'UPI'
              ? '1002_BANK_UPI'
              : dto.paymentMode === 'CARD'
                ? '1003_BANK_CARD'
                : '1001_CASH';

        acctRows.push({
          tenantId,
          transactionId: txId,
          accountCode: debitAccountCode,
          accountType: AccountType.ASSET,
          debitInr: paiseToInrString(totals.totalAmountPaise),
          creditInr: '0.00',
          referenceType: 'SALE',
          referenceId: saleInvoice.id,
          narration: `POS ${invoiceNumber} (${dto.paymentMode})`,
        });
      }

      acctRows.push({
        tenantId,
        transactionId: txId,
        accountCode: '4001_SALES',
        accountType: AccountType.REVENUE,
        debitInr: '0.00',
        creditInr: paiseToInrString(totals.subtotalPaise),
        referenceType: 'SALE',
        referenceId: saleInvoice.id,
        narration: `POS Revenue ${invoiceNumber}`,
      });

      if (totals.gstAmountPaise > 0) {
        acctRows.push({
          tenantId,
          transactionId: txId,
          accountCode: '2200_GST_OUTPUT',
          accountType: AccountType.LIABILITY,
          debitInr: '0.00',
          creditInr: paiseToInrString(totals.gstAmountPaise),
          referenceType: 'SALE',
          referenceId: saleInvoice.id,
          narration: `GST Output ${invoiceNumber}`,
        });
      }

      await tx.accountingEntry.createMany({ data: acctRows });

      return {
        invoice: this.formatInvoiceReceipt(
          saleInvoice,
          tenant,
          resolvedCustomer ?? saleInvoice.customer,
        ),
        ledgerRowsAppended: ledgerRows,
      };
    });
  }

  private formatInvoiceReceipt(
    invoice: {
      id: string;
      invoiceNumber: string;
      invoiceType: string;
      paymentMode: string;
      subtotalInr: Prisma.Decimal;
      gstAmountInr: Prisma.Decimal;
      totalAmountInr: Prisma.Decimal;
      createdAt: Date;
      items: Array<{
        id: string;
        variantId: string;
        qtyUnits: number;
        unitPriceInr: Prisma.Decimal;
        gstRatePercent: Prisma.Decimal;
        lineTotalInr: Prisma.Decimal;
        variant: {
          brand: string;
          productName: string;
          packLabel: string;
          hsnCode: string;
        };
      }>;
    },
    tenant: {
      shopName: string;
      ownerName: string;
      phone: string;
      addressLine: string;
      city: string;
      state: string;
      pincode: string;
      taxProfile: TaxProfile;
      gstin: string | null;
    },
    customer: { id: string; customerName: string; phone: string } | null,
  ) {
    let cgstTotalPaise = 0;
    let sgstTotalPaise = 0;

    const lines = invoice.items.map((item) => {
      const breakdown = calculateLineTaxPaise({
        qtyUnits: item.qtyUnits,
        unitPricePaise: inrToPaise(item.unitPriceInr.toString()),
        gstRatePercent: Number(item.gstRatePercent.toString()),
        taxProfile: tenant.taxProfile as TaxProfileValue,
      });
      cgstTotalPaise += breakdown.cgstPaise;
      sgstTotalPaise += breakdown.sgstPaise;

      return {
        id: item.id,
        variantId: item.variantId,
        brand: item.variant.brand,
        productName: item.variant.productName,
        packLabel: item.variant.packLabel,
        hsnCode: item.variant.hsnCode,
        qtyUnits: item.qtyUnits,
        unitPriceInr: paiseToInrString(inrToPaise(item.unitPriceInr.toString())),
        gstRatePercent: breakdown.effectiveGstRatePercent.toFixed(2),
        taxableValueInr: paiseToInrString(breakdown.subtotalPaise),
        cgstInr: paiseToInrString(breakdown.cgstPaise),
        sgstInr: paiseToInrString(breakdown.sgstPaise),
        lineTotalInr: paiseToInrString(inrToPaise(item.lineTotalInr.toString())),
      };
    });

    return {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      invoiceType: invoice.invoiceType,
      paymentMode: invoice.paymentMode,
      subtotalInr: paiseToInrString(inrToPaise(invoice.subtotalInr.toString())),
      gstAmountInr: paiseToInrString(inrToPaise(invoice.gstAmountInr.toString())),
      cgstTotalInr: paiseToInrString(cgstTotalPaise),
      sgstTotalInr: paiseToInrString(sgstTotalPaise),
      totalAmountInr: paiseToInrString(inrToPaise(invoice.totalAmountInr.toString())),
      createdAt: invoice.createdAt,
      shop: {
        shopName: tenant.shopName,
        ownerName: tenant.ownerName,
        phone: tenant.phone,
        addressLine: tenant.addressLine,
        city: tenant.city,
        state: tenant.state,
        pincode: tenant.pincode,
        taxProfile: tenant.taxProfile,
        gstin: tenant.gstin,
      },
      customer,
      items: lines,
    };
  }

  async getInvoices(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);
    const [tenant, invoices] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.saleInvoice.findMany({
        where: { tenantId },
        include: {
          items: { include: { variant: true } },
          customer: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    if (!tenant) {
      throw new NotFoundException('Shop tenant not found');
    }

    return {
      invoices: invoices.map((inv) =>
        this.formatInvoiceReceipt(inv, tenant, inv.customer),
      ),
    };
  }

  async getInvoiceById(rawTenantId: string | null, invoiceId: string) {
    const tenantId = this.assertTenantId(rawTenantId);
    const [tenant, invoice] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.saleInvoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: {
          items: { include: { variant: true } },
          customer: true,
        },
      }),
    ]);

    if (!tenant || !invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return {
      invoice: this.formatInvoiceReceipt(invoice, tenant, invoice.customer),
    };
  }

  async getStockCountPreview(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);

    const rows = await this.prisma.inventoryLedger.findMany({
      where: { tenantId },
      include: {
        storageZone: true,
        variant: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const grouped = new Map<
      string,
      {
        storageZoneId: string;
        storageZoneName: string;
        zoneType: StorageZoneType;
        variantId: string;
        brand: string;
        productName: string;
        packLabel: string;
        rows: typeof rows;
      }
    >();

    for (const row of rows) {
      const key = `${row.storageZoneId}::${row.variantId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.rows.push(row);
      } else {
        grouped.set(key, {
          storageZoneId: row.storageZoneId,
          storageZoneName: row.storageZone.name,
          zoneType: row.storageZone.zoneType,
          variantId: row.variantId,
          brand: row.variant.brand,
          productName: row.variant.productName,
          packLabel: row.variant.packLabel,
          rows: [row],
        });
      }
    }

    const lines = Array.from(grouped.values()).map((entry) => {
      let lastAdjustmentIdx = -1;
      for (let i = entry.rows.length - 1; i >= 0; i--) {
        if (
          entry.rows[i].movementType ===
          StockMovementType.WEEKLY_COUNT_ADJUSTMENT
        ) {
          lastAdjustmentIdx = i;
          break;
        }
      }

      let openingQty = 0;
      let inwardQty = 0;
      let posSoldQty = 0;
      let otherDelta = 0;
      let currentBookQty = 0;

      entry.rows.forEach((r, idx) => {
        currentBookQty += r.qtyDeltaUnits;
        if (lastAdjustmentIdx !== -1 && idx <= lastAdjustmentIdx) {
          openingQty += r.qtyDeltaUnits;
        } else if (r.movementType === StockMovementType.INWARD_GRN) {
          inwardQty += r.qtyDeltaUnits;
        } else if (r.movementType === StockMovementType.POS_SALE) {
          posSoldQty += Math.abs(r.qtyDeltaUnits);
        } else {
          otherDelta += r.qtyDeltaUnits;
        }
      });

      return {
        storageZoneId: entry.storageZoneId,
        storageZoneName: entry.storageZoneName,
        zoneType: entry.zoneType,
        variantId: entry.variantId,
        brand: entry.brand,
        productName: entry.productName,
        packLabel: entry.packLabel,
        openingQty,
        inwardQty,
        posSoldQty,
        otherDelta,
        currentBookQty,
      };
    });

    return { lines };
  }

  async submitWeeklyStockCount(
    rawTenantId: string | null,
    dto: WeeklyStockCountDto,
  ) {
    const tenantId = this.assertTenantId(rawTenantId);

    return this.prisma.$transaction(async (tx) => {
      await this.lockTenantZones(tx, tenantId);

      const results = [];
      for (const item of dto.counts) {
        const [zone, variant, ledgerAgg] = await Promise.all([
          tx.storageZone.findFirst({
            where: { id: item.storageZoneId, tenantId },
          }),
          tx.productVariant.findUnique({ where: { id: item.variantId } }),
          tx.inventoryLedger.aggregate({
            where: {
              tenantId,
              storageZoneId: item.storageZoneId,
              variantId: item.variantId,
            },
            _sum: { qtyDeltaUnits: true },
          }),
        ]);

        if (!zone) {
          throw new NotFoundException('Storage zone not found');
        }
        if (!variant) {
          throw new NotFoundException('Product variant not found');
        }

        const currentBookQty = ledgerAgg._sum.qtyDeltaUnits ?? 0;
        const delta = item.closingQtyUnits - currentBookQty;
        const variantLabel = `${variant.productName} ${variant.packLabel}`;

        if (delta === 0) {
          results.push({
            storageZoneId: zone.id,
            variantId: variant.id,
            variantLabel,
            previousBookQty: currentBookQty,
            closingQtyUnits: item.closingQtyUnits,
            adjustmentDelta: 0,
          });
          continue;
        }

        if (delta < 0) {
          await this.deductBatchesFefo(tx, tenantId, [
            {
              variantId: variant.id,
              variantLabel,
              qtyToDeduct: Math.abs(delta),
              storageZoneId: zone.id,
              movementType: StockMovementType.WEEKLY_COUNT_ADJUSTMENT,
              notes:
                dto.notes ??
                `Weekly Closing Count: Book ${currentBookQty} -> Closing ${item.closingQtyUnits} (Sold/Shrinkage ${Math.abs(delta)})`,
            },
          ]);
        } else {
          await tx.inventoryLedger.create({
            data: {
              tenantId,
              storageZoneId: zone.id,
              variantId: variant.id,
              movementType: StockMovementType.WEEKLY_COUNT_ADJUSTMENT,
              qtyDeltaUnits: delta,
              batchNumber: `WSC-${new Date().toISOString().slice(0, 10)}`,
              expiryDate: new Date(
                Date.now() + variant.shelfLifeDays * 24 * 60 * 60 * 1000,
              ),
              unitCostInr: variant.mrpInr.toString(),
              notes:
                dto.notes ??
                `Weekly Closing Count Surplus: Book ${currentBookQty} -> Closing ${item.closingQtyUnits}`,
            },
          });
        }

        results.push({
          storageZoneId: zone.id,
          variantId: variant.id,
          variantLabel,
          previousBookQty: currentBookQty,
          closingQtyUnits: item.closingQtyUnits,
          adjustmentDelta: delta,
        });
      }

      return { adjustedLines: results };
    });
  }

  async getLedger(rawTenantId: string | null) {
    const tenantId = this.assertTenantId(rawTenantId);
    const entries = await this.prisma.inventoryLedger.findMany({
      where: { tenantId },
      include: {
        storageZone: { select: { name: true, zoneType: true } },
        variant: {
          select: {
            id: true,
            eanBarcode: true,
            brand: true,
            productName: true,
            packLabel: true,
            requiresColdChain: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      entries: entries.map((e) => ({
        ...e,
        unitCostInr: e.unitCostInr.toString(),
      })),
    };
  }
}
