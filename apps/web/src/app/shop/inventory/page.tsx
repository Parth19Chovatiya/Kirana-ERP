'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  PackagePlus,
  Pencil,
  Plus,
  Snowflake,
  Warehouse,
  X,
} from 'lucide-react';
import {
  evaluateZoneCapacity,
  formatIstDateTime,
  validateColdChainCompatibility,
} from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import { ShopProfileData, ShopShell } from '@/components/ShopShell';

interface ZoneDto {
  id: string;
  name: string;
  zoneType: 'AMBIENT_RACK' | 'COLD_COOLER' | 'FREEZER' | 'GODOWN_FLOOR';
  maxVolumeCc: number;
  maxWeightGrams: number;
  currentVolumeCc: number;
  currentWeightGrams: number;
  totalUnits: number;
  volumePercent: number;
  weightPercent: number;
  maxUtilizationPercent: number;
  status: 'OK' | 'WARNING' | 'BLOCKED';
  warningMessage: string | null;
}

interface CatalogVariantDto {
  id: string;
  categoryId: string;
  brand: string;
  productName: string;
  packLabel: string;
  eanBarcode: string;
  mrpInr: string;
  packWeightGrams: number;
  unitVolumeCc: number;
  unitsPerCase: number;
  hsnCode: string;
  gstRatePercent: string;
  shelfLifeDays: number;
  requiresColdChain: boolean;
  totalStockUnits: number;
  maxStockUnits: number | null;
  isLowStock: boolean;
  expiryBadge: { level: string; label: string } | null;
  category: { id: string; name: string; slug: string };
}

interface CategoryBrandGroup {
  brand: string;
  variants: CatalogVariantDto[];
}

interface SubCategoryNode {
  id: string;
  name: string;
  slug: string;
  brands: CategoryBrandGroup[];
}

interface DepartmentNode {
  id: string;
  name: string;
  slug: string;
  categories: SubCategoryNode[];
}

interface BatchRowDto {
  storageZoneId: string;
  storageZoneName: string;
  zoneType: string;
  variantId: string;
  brand: string;
  productName: string;
  packLabel: string;
  batchNumber: string;
  expiryDate: string | null;
  qtyUnits: number;
  unitCostInr: string;
  requiresColdChain: boolean;
  expiryBadge: { level: string; label: string };
}

const ZONE_PRESETS: Array<{
  label: string;
  name: string;
  zoneType: ZoneDto['zoneType'];
  widthFt: string;
  depthFt: string;
  heightFt: string;
  maxLoadKg: string;
}> = [
  {
    label: '4-Shelf Kirana Rack',
    name: '4-Shelf Kirana Rack',
    zoneType: 'AMBIENT_RACK',
    widthFt: '3.0',
    depthFt: '1.5',
    heightFt: '5.0',
    maxLoadKg: '150',
  },
  {
    label: '320L Visi-Cooler',
    name: '320L Visi-Cooler',
    zoneType: 'COLD_COOLER',
    widthFt: '2.0',
    depthFt: '1.88',
    heightFt: '3.0',
    maxLoadKg: '120',
  },
  {
    label: '200L Freezer',
    name: '200L Deep Freezer',
    zoneType: 'FREEZER',
    widthFt: '2.6',
    depthFt: '1.8',
    heightFt: '1.5',
    maxLoadKg: '100',
  },
  {
    label: 'Godown Floor Bay',
    name: 'Godown Floor Bay',
    zoneType: 'GODOWN_FLOOR',
    widthFt: '5.0',
    depthFt: '4.0',
    heightFt: '5.0',
    maxLoadKg: '500',
  },
];

const ZONE_TYPE_LABEL: Record<ZoneDto['zoneType'], string> = {
  AMBIENT_RACK: 'Ambient / Main Shop',
  COLD_COOLER: 'Fridge / Cooler',
  FREEZER: 'Deep Freezer',
  GODOWN_FLOOR: 'Godown Floor',
};

const CUBIC_FT_TO_CC = 28316.8466;

function formatLitres(cc: number): string {
  return `${(cc / 1000).toFixed(1)} L`;
}

function friendlyExpiryLabel(label: string): string {
  return label.replace('FEFO First', 'Sell First');
}

export default function InventoryCatalogPage() {
  const [profile, setProfile] = useState<ShopProfileData | null>(null);
  const [tree, setTree] = useState<DepartmentNode[]>([]);
  const [variants, setVariants] = useState<CatalogVariantDto[]>([]);
  const [zones, setZones] = useState<ZoneDto[]>([]);
  const [batches, setBatches] = useState<BatchRowDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedCatId, setSelectedCatId] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState<boolean>(false);

  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Max Stock inline editor state
  const [editingMaxId, setEditingMaxId] = useState<string | null>(null);
  const [editingMaxVal, setEditingMaxVal] = useState<string>('');
  const [savingMax, setSavingMax] = useState<boolean>(false);

  // Add Stock Modal State
  const [grnVariant, setGrnVariant] = useState<CatalogVariantDto | null>(null);
  const [grnZoneId, setGrnZoneId] = useState<string>('');
  const [entryMode, setEntryMode] = useState<'UNITS' | 'CASES'>('UNITS');
  const [grnQty, setGrnQty] = useState<string>('30');
  const [grnBatch, setGrnBatch] = useState<string>('');
  const [grnExpiry, setGrnExpiry] = useState<string>('');
  const [grnUnitCost, setGrnUnitCost] = useState<string>('');
  const [grnError, setGrnError] = useState<string | null>(null);
  const [softConfirmWarning, setSoftConfirmWarning] = useState<string | null>(
    null,
  );
  const [grnSubmitting, setGrnSubmitting] = useState(false);

  // Add Zone Modal State (Feet + kg, shown only in Warehouse Mode)
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [zoneName, setZoneName] = useState('4-Shelf Kirana Rack');
  const [zoneType, setZoneType] = useState<ZoneDto['zoneType']>('AMBIENT_RACK');
  const [zoneWidthFt, setZoneWidthFt] = useState('3.0');
  const [zoneDepthFt, setZoneDepthFt] = useState('1.5');
  const [zoneHeightFt, setZoneHeightFt] = useState('5.0');
  const [zoneMaxLoadKg, setZoneMaxLoadKg] = useState('150');
  const [zoneSubmitting, setZoneSubmitting] = useState(false);

  const warehouseMode = profile?.tenant.warehouseMode ?? false;

  async function loadData() {
    setLoading(true);
    try {
      const [catRes, invRes] = await Promise.all([
        apiRequest<{ tree: DepartmentNode[]; variants: CatalogVariantDto[] }>(
          '/shop/catalog',
        ),
        apiRequest<{ zones: ZoneDto[]; batches: BatchRowDto[] }>(
          '/shop/inventory',
        ),
      ]);
      setTree(catRes.tree);
      setVariants(catRes.variants);
      setZones(invRes.zones);
      setBatches(invRes.batches);
      if (catRes.tree.length > 0 && !selectedDeptId) {
        setSelectedDeptId(catRes.tree[0].id);
      }
      if (invRes.zones.length > 0 && !grnZoneId) {
        setGrnZoneId(invRes.zones[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('filter') === 'low') {
        setLowStockOnly(true);
      }
    }
    void loadData();
  }, []);

  const activeDept = useMemo(
    () => tree.find((d) => d.id === selectedDeptId) ?? tree[0] ?? null,
    [tree, selectedDeptId],
  );

  const subCategories = activeDept?.categories ?? [];

  const availableBrands = useMemo(() => {
    const cats =
      selectedCatId === 'ALL'
        ? subCategories
        : subCategories.filter((c) => c.id === selectedCatId);
    const brandSet = new Set<string>();
    for (const c of cats) {
      for (const b of c.brands) brandSet.add(b.brand);
    }
    return Array.from(brandSet);
  }, [subCategories, selectedCatId]);

  const filteredVariants = useMemo(() => {
    return variants.filter((v) => {
      if (selectedCatId !== 'ALL' && v.categoryId !== selectedCatId) {
        return false;
      }
      if (selectedBrand !== 'ALL' && v.brand !== selectedBrand) {
        return false;
      }
      if (lowStockOnly && !v.isLowStock) {
        return false;
      }
      return true;
    });
  }, [variants, selectedCatId, selectedBrand, lowStockOnly]);

  function openGrnModal(variant: CatalogVariantDto) {
    setGrnVariant(variant);
    setGrnError(null);
    setSoftConfirmWarning(null);
    setEntryMode('UNITS');
    setGrnQty('30');
    setGrnBatch(
      `${variant.brand.slice(0, 3).toUpperCase()}-${new Date()
        .toISOString()
        .slice(2, 10)
        .replace(/-/g, '')}`,
    );
    const defaultExp = new Date(
      Date.now() + variant.shelfLifeDays * 24 * 60 * 60 * 1000,
    );
    setGrnExpiry(defaultExp.toISOString().slice(0, 10));
    const estCost = (Number(variant.mrpInr) * 0.86).toFixed(2);
    setGrnUnitCost(estCost);

    const compatibleZone = variant.requiresColdChain
      ? zones.find(
          (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
        ) ?? zones[0]
      : zones.find((z) => z.zoneType === 'AMBIENT_RACK') ??
        zones.find((z) => z.zoneType === 'GODOWN_FLOOR') ??
        zones[0];

    if (compatibleZone) {
      setGrnZoneId(compatibleZone.id);
    }
  }

  const effectiveAddUnits = useMemo(() => {
    if (!grnVariant) return 0;
    const raw = Math.max(0, Math.floor(Number(grnQty) || 0));
    return entryMode === 'CASES' ? raw * grnVariant.unitsPerCase : raw;
  }, [grnVariant, grnQty, entryMode]);

  const grnPreview = useMemo(() => {
    if (!grnVariant || !grnZoneId) return null;
    const zone = zones.find((z) => z.id === grnZoneId);
    if (!zone) return null;
    const hasColdZone = zones.some(
      (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
    );
    const coldCheck = validateColdChainCompatibility(
      grnVariant.requiresColdChain,
      zone.zoneType,
    );
    const capacity = evaluateZoneCapacity({
      maxVolumeCc: zone.maxVolumeCc,
      maxWeightGrams: zone.maxWeightGrams,
      currentVolumeCc: zone.currentVolumeCc,
      currentWeightGrams: zone.currentWeightGrams,
      addVolumeCc: effectiveAddUnits * grnVariant.unitVolumeCc,
      addWeightGrams: effectiveAddUnits * grnVariant.packWeightGrams,
    });
    return { zone, hasColdZone, coldCheck, capacity };
  }, [grnVariant, grnZoneId, effectiveAddUnits, zones]);

  const convertedZoneSpecs = useMemo(() => {
    const w = Math.max(0.1, Number(zoneWidthFt) || 0);
    const d = Math.max(0.1, Number(zoneDepthFt) || 0);
    const h = Math.max(0.1, Number(zoneHeightFt) || 0);
    const kg = Math.max(1, Number(zoneMaxLoadKg) || 0);
    const maxVolumeCc = Math.max(1000, Math.round(w * d * h * CUBIC_FT_TO_CC));
    const maxWeightGrams = Math.max(1000, Math.round(kg * 1000));
    return {
      maxVolumeCc,
      maxWeightGrams,
      litres: (maxVolumeCc / 1000).toFixed(1),
      kg: (maxWeightGrams / 1000).toFixed(1),
    };
  }, [zoneWidthFt, zoneDepthFt, zoneHeightFt, zoneMaxLoadKg]);

  function applyZonePreset(preset: (typeof ZONE_PRESETS)[number]) {
    setZoneName(preset.name);
    setZoneType(preset.zoneType);
    setZoneWidthFt(preset.widthFt);
    setZoneDepthFt(preset.depthFt);
    setZoneHeightFt(preset.heightFt);
    setZoneMaxLoadKg(preset.maxLoadKg);
  }

  async function saveMaxStock(variantId: string, val: number | null) {
    setSavingMax(true);
    try {
      await apiRequest(`/shop/catalog/${variantId}/max-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ maxStockUnits: val }),
      });
      setEditingMaxId(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Max Stock',
      });
    } finally {
      setSavingMax(false);
    }
  }

  async function submitGrn(e: React.FormEvent | null, confirmOverride = false) {
    if (e) e.preventDefault();
    if (!grnVariant) return;
    setGrnError(null);
    if (!confirmOverride) {
      setSoftConfirmWarning(null);
    }
    setGrnSubmitting(true);
    try {
      const res = await apiRequest<{
        requiresConfirmation?: boolean;
        warningMessage: string | null;
      }>('/shop/inventory/grn', {
        method: 'POST',
        body: JSON.stringify({
          storageZoneId: grnZoneId,
          variantId: grnVariant.id,
          qtyUnits: effectiveAddUnits,
          batchNumber: grnBatch,
          expiryDate: grnExpiry || null,
          unitCostInr: grnUnitCost,
          confirmOverride,
        }),
      });

      if (res.requiresConfirmation && res.warningMessage) {
        setSoftConfirmWarning(res.warningMessage);
        return;
      }

      setGrnVariant(null);
      setSoftConfirmWarning(null);
      if (res.warningMessage) {
        setBanner({
          type: grnVariant.requiresColdChain ? 'warning' : 'info',
          text: `Stock added (${effectiveAddUnits} × ${grnVariant.productName}). Note: ${res.warningMessage}`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `Stock added: +${effectiveAddUnits} units of ${grnVariant.productName} (${grnVariant.packLabel}).`,
        });
      }
      await loadData();
    } catch (err) {
      setGrnError(err instanceof Error ? err.message : 'Failed to add stock');
    } finally {
      setGrnSubmitting(false);
    }
  }

  async function submitNewZone(e: React.FormEvent) {
    e.preventDefault();
    setZoneSubmitting(true);
    try {
      await apiRequest('/shop/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName,
          zoneType,
          maxVolumeCc: convertedZoneSpecs.maxVolumeCc,
          maxWeightGrams: convertedZoneSpecs.maxWeightGrams,
          tempMinC:
            zoneType === 'COLD_COOLER' ? 2 : zoneType === 'FREEZER' ? -18 : null,
          tempMaxC:
            zoneType === 'COLD_COOLER' ? 6 : zoneType === 'FREEZER' ? -12 : null,
        }),
      });
      setShowZoneModal(false);
      setBanner({
        type: 'success',
        text: `Storage zone "${zoneName}" (${convertedZoneSpecs.litres} L / ${convertedZoneSpecs.kg} kg) created.`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create storage zone',
      });
    } finally {
      setZoneSubmitting(false);
    }
  }

  return (
    <ShopShell onProfileLoaded={setProfile}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Food &amp; Dairy Stock Catalog
            </h2>
            <p className="text-sm text-slate-500">
              Browse Department → Category → Brand → Pack Size, set optional Max
              Stock limits, and add stock batches.
            </p>
          </div>
          {warehouseMode && (
            <button
              type="button"
              onClick={() => setShowZoneModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Add Storage Zone
            </button>
          )}
        </div>

        {banner && (
          <div
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
              banner.type === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : banner.type === 'info'
                  ? 'border-sky-300 bg-sky-50 text-sky-900'
                  : banner.type === 'error'
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Default Kirana Notice vs Warehouse Mode Storage Zone Bars */}
        {!warehouseMode ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm">
            <span>
              Using simple Kirana zones: <strong>Main Shop</strong> (ambient) &amp;{' '}
              <strong>Fridge / Cooler</strong> (cold chain).
            </span>
            <Link
              href="/shop/onboarding"
              className="font-semibold text-emerald-700 hover:underline"
            >
              Turn on Warehouse Mode in Shop Profile →
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {zones.map((z) => (
              <div
                key={z.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER' ? (
                      <Snowflake className="h-4 w-4 text-sky-600" />
                    ) : (
                      <Warehouse className="h-4 w-4 text-amber-600" />
                    )}
                    <span className="text-sm font-semibold text-slate-900">
                      {z.name}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      z.status === 'BLOCKED'
                        ? 'bg-red-100 text-red-700'
                        : z.status === 'WARNING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {z.volumePercent}% Vol • {z.weightPercent}% Wt
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      z.maxUtilizationPercent >= 100
                        ? 'bg-red-600'
                        : z.maxUtilizationPercent > 85
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.min(100, z.maxUtilizationPercent)}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                  <span>
                    {formatLitres(z.currentVolumeCc)} /{' '}
                    {formatLitres(z.maxVolumeCc)} •{' '}
                    {(z.currentWeightGrams / 1000).toFixed(1)} /{' '}
                    {(z.maxWeightGrams / 1000).toFixed(1)} kg
                  </span>
                  <span>{z.totalUnits} units</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4-Level Hierarchical Catalog Drilldown */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {/* Level 1: Department + Low Stock Filter */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Dept:
              </span>
              {tree.map((dept) => (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(dept.id);
                    setSelectedCatId('ALL');
                    setSelectedBrand('ALL');
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    activeDept?.id === dept.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {dept.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLowStockOnly((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                lowStockOnly
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100'
              }`}
            >
              {lowStockOnly ? 'Showing Low Stock Only ✕' : 'Filter: Low Stock'}
            </button>
          </div>

          {/* Level 2: Category */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Category:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedCatId('ALL');
                setSelectedBrand('ALL');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                selectedCatId === 'ALL'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Categories
            </button>
            {subCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCatId(cat.id);
                  setSelectedBrand('ALL');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  selectedCatId === cat.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Level 3: Brand */}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Brand:
            </span>
            <button
              type="button"
              onClick={() => setSelectedBrand('ALL')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                selectedBrand === 'ALL'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Brands
            </button>
            {availableBrands.map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setSelectedBrand(brand)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  selectedBrand === brand
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          {/* Level 4: Pack Variants */}
          {loading ? (
            <p className="text-sm text-slate-500">Loading catalog...</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredVariants.map((v) => {
                const isEditingMax = editingMaxId === v.id;
                return (
                  <div
                    key={v.id}
                    data-testid={`variant-card-${v.id}`}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 transition hover:border-emerald-300"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                            {v.category.name} • {v.brand}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">
                            {v.productName}
                          </h4>
                          <p className="text-xs font-medium text-slate-700">
                            {v.packLabel}
                          </p>
                        </div>
                        <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-900">
                          MRP ₹{v.mrpInr}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            v.requiresColdChain
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {v.requiresColdChain ? 'Cold Storage' : 'Main Shop'}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                          {v.unitsPerCase}/case • {v.packWeightGrams}g
                        </span>
                        {v.isLowStock && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                            Low Stock
                          </span>
                        )}
                      </div>

                      {/* Optional Simple Max Stock (units) per SKU */}
                      <div className="mt-3 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px]">
                        {!isEditingMax ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">
                              Max Stock Limit:{' '}
                              <strong className="text-slate-900">
                                {v.maxStockUnits !== null
                                  ? `${v.maxStockUnits} units`
                                  : 'Not set'}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMaxId(v.id);
                                setEditingMaxVal(
                                  v.maxStockUnits !== null
                                    ? String(v.maxStockUnits)
                                    : '',
                                );
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                            >
                              <Pencil className="h-3 w-3" />
                              {v.maxStockUnits !== null ? 'Edit' : 'Set Max'}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              value={editingMaxVal}
                              onChange={(e) => setEditingMaxVal(e.target.value)}
                              placeholder="Max units"
                              className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                            />
                            <button
                              type="button"
                              disabled={savingMax}
                              onClick={() =>
                                void saveMaxStock(
                                  v.id,
                                  editingMaxVal.trim()
                                    ? Math.max(1, Number(editingMaxVal))
                                    : null,
                                )
                              }
                              className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMaxId(null)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Stock: {v.totalStockUnits} units
                        </div>
                        {v.expiryBadge && (
                          <div
                            className={`text-[11px] font-medium ${
                              v.expiryBadge.level === 'CRITICAL_48H' ||
                              v.expiryBadge.level === 'EXPIRED'
                                ? 'text-red-600'
                                : v.expiryBadge.level === 'WARNING_7D'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            Expiry: {friendlyExpiryLabel(v.expiryBadge.label)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openGrnModal(v)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        Add Stock
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Batches Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">
            Active Batches (Sell Earliest Expiry First)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Item</th>
                  <th className="py-2 pr-4 font-semibold">Storage Zone</th>
                  <th className="py-2 pr-4 font-semibold">Batch</th>
                  <th className="py-2 pr-4 font-semibold">Expiry (IST)</th>
                  <th className="py-2 pr-4 font-semibold">Shelf Life</th>
                  <th className="py-2 text-right font-semibold">Balance Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr
                    key={`${b.storageZoneId}-${b.variantId}-${b.batchNumber}`}
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {b.productName} ({b.packLabel})
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {b.storageZoneName}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-700">
                      {b.batchNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {b.expiryDate ? formatIstDateTime(b.expiryDate) : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          b.expiryBadge.level === 'CRITICAL_48H' ||
                          b.expiryBadge.level === 'EXPIRED'
                            ? 'bg-red-100 text-red-700'
                            : b.expiryBadge.level === 'WARNING_7D'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {friendlyExpiryLabel(b.expiryBadge.label)}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-bold text-slate-900">
                      {b.qtyUnits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Add Stock Modal */}
      {grnVariant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Add Stock Entry
                </h3>
                <p className="text-xs text-slate-500">
                  {grnVariant.productName.startsWith(grnVariant.brand)
                    ? grnVariant.productName
                    : `${grnVariant.brand} ${grnVariant.productName}`}{' '}
                  — {grnVariant.packLabel} ({grnVariant.unitsPerCase} units/case
                  • {grnVariant.packWeightGrams}g)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrnVariant(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {grnError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{grnError}</span>
              </div>
            )}

            {/* Soft Confirmation Prompt for Cold-Chain Issues */}
            {softConfirmWarning && (
              <div
                role="alert"
                className="mb-4 space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900"
              >
                <div className="flex items-start gap-2 font-medium">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{softConfirmWarning}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSoftConfirmWarning(null)}
                    className="rounded-md border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Change Zone / Qty
                  </button>
                  <button
                    type="button"
                    disabled={grnSubmitting}
                    onClick={() => void submitGrn(null, true)}
                    className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700"
                  >
                    {grnSubmitting ? 'Adding...' : 'Confirm & Add Anyway'}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={(e) => void submitGrn(e, false)} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Storage Zone
                </label>
                <select
                  value={grnZoneId}
                  onChange={(e) => {
                    setGrnZoneId(e.target.value);
                    setGrnError(null);
                    setSoftConfirmWarning(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({ZONE_TYPE_LABEL[z.zoneType]}
                      {warehouseMode ? ` — ${z.volumePercent}% full` : ''})
                    </option>
                  ))}
                </select>
              </div>

              {/* Cold-chain soft preview warning OR Warehouse Mode non-blocking info note */}
              {grnPreview &&
                grnVariant.requiresColdChain &&
                (!grnPreview.hasColdZone ||
                  !grnPreview.coldCheck.valid ||
                  grnPreview.capacity.status === 'BLOCKED') && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {!grnPreview.hasColdZone
                      ? 'Warning: No Fridge / Cooler is configured for cold-chain stock.'
                      : !grnPreview.coldCheck.valid
                        ? `Cold-Chain Notice: ${grnPreview.zone.name} is ambient — Fridge / Cooler is recommended.`
                        : `Fridge Capacity Notice: Projected fill is ${grnPreview.capacity.volumePercent}% Vol / ${grnPreview.capacity.weightPercent}% Wt.`}
                  </div>
                )}

              {grnPreview &&
                !grnVariant.requiresColdChain &&
                warehouseMode &&
                grnPreview.capacity.status !== 'OK' && (
                  <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                    <span>
                      Warehouse Info Note: Projected shelf fill is{' '}
                      {grnPreview.capacity.maxUtilizationPercent}% (ambient stock
                      is never blocked).
                    </span>
                  </div>
                )}

              {/* Units vs Cases/Crates Toggle */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Entry Mode
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    = {effectiveAddUnits} total units
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('UNITS');
                      setGrnQty('30');
                      setGrnError(null);
                      setSoftConfirmWarning(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition ${
                      entryMode === 'UNITS'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Loose Units
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('CASES');
                      setGrnQty('1');
                      setGrnError(null);
                      setSoftConfirmWarning(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition ${
                      entryMode === 'CASES'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Cases / Crates (×{grnVariant.unitsPerCase})
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {entryMode === 'CASES'
                      ? 'Number of Cases / Crates'
                      : 'Quantity (Units)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={grnQty}
                    onChange={(e) => {
                      setGrnQty(e.target.value);
                      setGrnError(null);
                      setSoftConfirmWarning(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Cost per Unit (₹)
                  </label>
                  <input
                    type="text"
                    required
                    value={grnUnitCost}
                    onChange={(e) => setGrnUnitCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Batch Number
                  </label>
                  <input
                    type="text"
                    required
                    value={grnBatch}
                    onChange={(e) => setGrnBatch(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Expiry Date{' '}
                    <span className="font-normal text-slate-400">
                      ({grnVariant.shelfLifeDays}d shelf life)
                    </span>
                  </label>
                  <input
                    type="date"
                    value={grnExpiry}
                    onChange={(e) => setGrnExpiry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {grnPreview && warehouseMode && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Projected Fill:{' '}
                  <strong>
                    {formatLitres(grnPreview.capacity.nextVolumeCc)} /{' '}
                    {formatLitres(grnPreview.zone.maxVolumeCc)} (
                    {grnPreview.capacity.volumePercent}%)
                  </strong>{' '}
                  •{' '}
                  <strong>
                    {(grnPreview.capacity.nextWeightGrams / 1000).toFixed(2)} /{' '}
                    {(grnPreview.zone.maxWeightGrams / 1000).toFixed(2)} kg (
                    {grnPreview.capacity.weightPercent}%)
                  </strong>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGrnVariant(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={grnSubmitting || effectiveAddUnits <= 0}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {grnSubmitting ? 'Adding Stock...' : 'Confirm & Add Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Storage Zone Modal (Warehouse Mode Only) */}
      {showZoneModal && warehouseMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Add Storage Zone
                </h3>
                <p className="text-xs text-slate-500">
                  Pick a standard Kirana preset or enter rack dimensions in Feet
                  &amp; Load in kg.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowZoneModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4">
              <div className="mb-1.5 text-xs font-semibold text-slate-700">
                1-Tap Store Presets
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ZONE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyZonePreset(preset)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      zoneName === preset.name && zoneType === preset.zoneType
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-semibold">{preset.label}</div>
                    <div className="text-[11px] text-slate-500">
                      {preset.widthFt}×{preset.depthFt}×{preset.heightFt} ft •{' '}
                      {preset.maxLoadKg} kg
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={submitNewZone} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Zone Name
                  </label>
                  <input
                    type="text"
                    required
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    placeholder="Dairy Cooler 2"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Zone Type
                  </label>
                  <select
                    value={zoneType}
                    onChange={(e) =>
                      setZoneType(e.target.value as ZoneDto['zoneType'])
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="AMBIENT_RACK">Ambient Rack</option>
                    <option value="COLD_COOLER">Fridge / Cooler (2–6°C)</option>
                    <option value="FREEZER">Deep Freezer (-18°C)</option>
                    <option value="GODOWN_FLOOR">Godown Floor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Width (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneWidthFt}
                    onChange={(e) => setZoneWidthFt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Depth (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneDepthFt}
                    onChange={(e) => setZoneDepthFt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Height (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneHeightFt}
                    onChange={(e) => setZoneHeightFt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Max Load (kg)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="5"
                    required
                    value={zoneMaxLoadKg}
                    onChange={(e) => setZoneMaxLoadKg(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Converted Capacity: <strong>{convertedZoneSpecs.litres} L</strong>{' '}
                • Max Structural Load: <strong>{convertedZoneSpecs.kg} kg</strong>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowZoneModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={zoneSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  {zoneSubmitting ? 'Saving...' : 'Create Zone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ShopShell>
  );
}
