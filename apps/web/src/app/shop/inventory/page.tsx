'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  PackagePlus,
  Pencil,
  Plus,
  Snowflake,
  Warehouse,
  X,
} from 'lucide-react';
import { formatIstDateTime } from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import { ShopShell, useShopProfile } from '@/components/ShopShell';
import {
  getProductSurfaceBg,
  ProductPackIcon,
} from '@/components/product-icons/ProductPackIcon';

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

interface SubCategoryNode {
  id: string;
  name: string;
  slug: string;
  brands: Array<{ brand: string; variants: CatalogVariantDto[] }>;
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

const CUBIC_FT_TO_CC = 28316.8466;

function formatLitres(cc: number): string {
  return `${(cc / 1000).toFixed(1)} L`;
}

function friendlyExpiryLabel(label: string): string {
  return label.replace('FEFO First', 'Sell First');
}

function stockBarColor(v: CatalogVariantDto): string {
  if (v.totalStockUnits === 0) return 'bg-rose-500';
  if (v.isLowStock) return 'bg-amber-500';
  return 'bg-emerald-600';
}

function stockBarWidth(v: CatalogVariantDto): number {
  const denom = v.maxStockUnits ?? 50;
  return Math.min(100, Math.max(4, Math.round((v.totalStockUnits / denom) * 100)));
}

function InventoryCatalogContent() {
  const {
    profile,
    dataVersion,
    refreshProfile,
    toggleWarehouseMode,
    warehouseSaving,
    openAddStock,
    notify,
  } = useShopProfile();

  const [tree, setTree] = useState<DepartmentNode[]>([]);
  const [variants, setVariants] = useState<CatalogVariantDto[]>([]);
  const [zones, setZones] = useState<ZoneDto[]>([]);
  const [batches, setBatches] = useState<BatchRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedCatId, setSelectedCatId] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState<boolean>(false);

  const [editingMaxId, setEditingMaxId] = useState<string | null>(null);
  const [editingMaxVal, setEditingMaxVal] = useState<string>('');
  const [savingMax, setSavingMax] = useState<boolean>(false);

  // Add Storage Zone Modal State (Warehouse Mode Only)
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [zoneName, setZoneName] = useState('4-Shelf Kirana Rack');
  const [zoneType, setZoneType] = useState<ZoneDto['zoneType']>('AMBIENT_RACK');
  const [zoneWidthFt, setZoneWidthFt] = useState('3.0');
  const [zoneDepthFt, setZoneDepthFt] = useState('1.5');
  const [zoneHeightFt, setZoneHeightFt] = useState('5.0');
  const [zoneMaxLoadKg, setZoneMaxLoadKg] = useState('150');
  const [zoneSubmitting, setZoneSubmitting] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);

  const warehouseMode = profile?.tenant.warehouseMode ?? false;

  async function loadData() {
    setLoading(true);
    setLoadError(null);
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
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load stock catalog.',
      );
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
  }, [dataVersion]);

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
    setZoneError(null);
  }

  async function saveMaxStock(variantId: string, val: number | null) {
    setSavingMax(true);
    try {
      await apiRequest(`/shop/catalog/${variantId}/max-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ maxStockUnits: val }),
      });
      setEditingMaxId(null);
      notify('success', 'Max Stock limit updated.');
      await Promise.all([loadData(), refreshProfile()]);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to update Max Stock',
      );
    } finally {
      setSavingMax(false);
    }
  }

  async function submitNewZone(e: React.FormEvent) {
    e.preventDefault();
    setZoneError(null);
    if (zoneName.trim().length < 2) {
      setZoneError('Zone name must be at least 2 characters.');
      return;
    }

    setZoneSubmitting(true);
    try {
      await apiRequest('/shop/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName.trim(),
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
      notify(
        'success',
        `Storage zone "${zoneName.trim()}" (${convertedZoneSpecs.litres} L / ${convertedZoneSpecs.kg} kg) created.`,
      );
      await Promise.all([loadData(), refreshProfile()]);
    } catch (err) {
      setZoneError(
        err instanceof Error ? err.message : 'Could not create storage zone',
      );
    } finally {
      setZoneSubmitting(false);
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Stock &amp; Expiry Catalog
            </h2>
            <p className="text-sm text-slate-500">
              Track live stock health bars, set Max Stock limits, and restock any
              SKU in 2 taps.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {warehouseMode && (
              <button
                type="button"
                onClick={() => {
                  setZoneError(null);
                  setShowZoneModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" />
                Add Storage Zone
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddStock(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
            >
              <PackagePlus className="h-4 w-4" />
              + Add Stock
            </button>
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            {loadError}
          </div>
        )}

        {/* Default Simple Zone Note vs Warehouse Mode Space Cards */}
        {!warehouseMode ? (
          <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs text-slate-600">
            <span>
              Simple Store Zones active: <strong>Main Shop</strong> (ambient)
              &amp; <strong>Fridge / Cooler</strong> (cold chain).
            </span>
            <button
              type="button"
              disabled={warehouseSaving}
              onClick={() => void toggleWarehouseMode()}
              className="font-bold text-emerald-700 hover:underline"
            >
              Turn on Warehouse Mode →
            </button>
          </div>
        ) : (
          <div
            data-testid="inventory-warehouse-zones"
            className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3"
          >
            {zones.map((z) => (
              <div
                key={z.id}
                className="glass-card min-w-0 rounded-2xl p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER' ? (
                      <Snowflake className="h-4 w-4 text-sky-600" />
                    ) : (
                      <Warehouse className="h-4 w-4 text-amber-600" />
                    )}
                    <span className="font-display text-sm font-extrabold text-slate-900">
                      {z.name}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      z.status === 'BLOCKED'
                        ? 'bg-rose-100 text-rose-700'
                        : z.status === 'WARNING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {z.volumePercent}% Vol • {z.weightPercent}% Wt
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      z.maxUtilizationPercent >= 100
                        ? 'bg-rose-600'
                        : z.maxUtilizationPercent > 85
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.min(100, z.maxUtilizationPercent)}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] font-medium text-slate-500">
                  <span>
                    {formatLitres(z.currentVolumeCc)} /{' '}
                    {formatLitres(z.maxVolumeCc)} •{' '}
                    {(z.currentWeightGrams / 1000).toFixed(1)} /{' '}
                    {(z.maxWeightGrams / 1000).toFixed(1)} kg
                  </span>
                  <span className="tabular font-bold text-slate-700">
                    {z.totalUnits} units
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4-Level Hierarchical Catalog Browser */}
        <section className="glass-card min-w-0 rounded-2xl p-4 sm:p-6">
          {/* Category Tabs + Low Stock Toggle */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCatId('ALL');
                  setSelectedBrand('ALL');
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedCatId === 'ALL'
                    ? 'bg-emeraldDeep text-white'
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
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedCatId === cat.id
                      ? 'bg-emeraldDeep text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLowStockOnly((v) => !v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                lowStockOnly
                  ? 'bg-amber-500 text-white'
                  : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              {lowStockOnly ? 'Low Stock Filter ON ✓' : 'Low Stock Only'}
            </button>
          </div>

          {/* Brand Filter Chips */}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Brand:
            </span>
            <button
              type="button"
              onClick={() => setSelectedBrand('ALL')}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                selectedBrand === 'ALL'
                  ? 'bg-slate-900 text-white'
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
                className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                  selectedBrand === brand
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          {/* Product Grid with Health Bars & Instant + Restock */}
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Loading catalog...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredVariants.map((v) => {
                const isEditingMax = editingMaxId === v.id;
                const iconItem = {
                  variantId: v.id,
                  eanBarcode: v.eanBarcode,
                  brand: v.brand,
                  productName: v.productName,
                  packLabel: v.packLabel,
                  categoryName: v.category.name,
                  requiresColdChain: v.requiresColdChain,
                };
                return (
                  <div
                    key={v.id}
                    data-testid={`variant-card-${v.id}`}
                    className="product-card flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border p-1 ${getProductSurfaceBg(
                            iconItem,
                          )}`}
                        >
                          <ProductPackIcon item={iconItem} size="md" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="truncate text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              {v.category.name} • {v.brand}
                            </span>
                            <span className="tabular shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-900">
                              MRP ₹{v.mrpInr}
                            </span>
                          </div>
                          <h4 className="mt-0.5 truncate font-display text-sm font-extrabold text-slate-900">
                            {v.productName}
                          </h4>
                          <p className="truncate text-xs font-medium text-slate-500">
                            {v.packLabel}
                          </p>
                        </div>
                      </div>

                      {/* Stock Health Bar */}
                      <div className="mt-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700">
                            Stock: <span className="tabular font-mono">{v.totalStockUnits}</span> units
                          </span>
                          <span
                            className={`font-bold ${
                              v.totalStockUnits === 0
                                ? 'text-rose-600'
                                : v.isLowStock
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {v.totalStockUnits === 0
                              ? 'Empty'
                              : v.isLowStock
                                ? 'Low Stock'
                                : 'Healthy'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${stockBarColor(v)}`}
                            style={{ width: `${stockBarWidth(v)}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-bold ${
                            v.requiresColdChain
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {v.requiresColdChain ? 'Cold Fridge' : 'Main Shop'}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                          {v.unitsPerCase}/case
                        </span>
                        {v.expiryBadge && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${
                              v.expiryBadge.level === 'CRITICAL_48H' ||
                              v.expiryBadge.level === 'EXPIRED'
                                ? 'bg-rose-100 text-rose-700'
                                : v.expiryBadge.level === 'WARNING_7D'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {friendlyExpiryLabel(v.expiryBadge.label)}
                          </span>
                        )}
                      </div>

                      {/* Optional Simple Max Stock Limit */}
                      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
                        {!isEditingMax ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">
                              Max Stock:{' '}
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
                              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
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
                              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              {savingMax && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMaxId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-[11px] font-medium text-slate-500">
                        Shelf life: {v.shelfLifeDays}d
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddStock(v.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        + Restock
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Batches (FEFO) */}
        <section className="glass-card min-w-0 rounded-2xl p-4 sm:p-6">
          <h3 className="mb-3 font-display text-base font-extrabold text-slate-900">
            Active Batches (Sell Earliest Expiry First)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-bold">Product</th>
                  <th className="py-2 pr-4 font-bold">Storage Zone</th>
                  <th className="py-2 pr-4 font-bold">Batch #</th>
                  <th className="py-2 pr-4 font-bold">Expiry</th>
                  <th className="py-2 pr-4 font-bold">Priority</th>
                  <th className="py-2 text-right font-bold">Units</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr
                    key={`${b.storageZoneId}-${b.variantId}-${b.batchNumber}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2">
                        <ProductPackIcon item={b} size="xs" />
                        <div>
                          <div className="font-bold text-slate-900">
                            {b.productName} ({b.packLabel})
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {b.brand}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {b.storageZoneName}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600">
                      {b.batchNumber}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {b.expiryDate
                        ? formatIstDateTime(b.expiryDate).split(',')[0]
                        : 'No expiry'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          b.expiryBadge.level === 'CRITICAL_48H' ||
                          b.expiryBadge.level === 'EXPIRED'
                            ? 'bg-rose-100 text-rose-700'
                            : b.expiryBadge.level === 'WARNING_7D'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {friendlyExpiryLabel(b.expiryBadge.label)}
                      </span>
                    </td>
                    <td className="tabular py-2.5 text-right font-mono font-extrabold text-slate-900">
                      {b.qtyUnits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Add Storage Zone Modal (Warehouse Mode Only — Visible Error + Spinner) */}
      {showZoneModal && warehouseMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-900">
                  Add Storage Zone
                </h3>
                <p className="text-xs text-slate-500">
                  Pick a 1-tap preset or enter dimensions in Feet &amp; Load in kg.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowZoneModal(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {zoneError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{zoneError}</span>
              </div>
            )}

            <div className="mb-4">
              <div className="mb-1.5 text-xs font-bold text-slate-700">
                1-Tap Store Presets
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ZONE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyZonePreset(preset)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                      zoneName === preset.name && zoneType === preset.zoneType
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold">{preset.label}</div>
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
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Zone Name
                  </label>
                  <input
                    type="text"
                    required
                    value={zoneName}
                    onChange={(e) => {
                      setZoneName(e.target.value);
                      setZoneError(null);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Zone Type
                  </label>
                  <select
                    value={zoneType}
                    onChange={(e) => {
                      setZoneType(e.target.value as ZoneDto['zoneType']);
                      setZoneError(null);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Width (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneWidthFt}
                    onChange={(e) => setZoneWidthFt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Depth (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneDepthFt}
                    onChange={(e) => setZoneDepthFt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Height (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    required
                    value={zoneHeightFt}
                    onChange={(e) => setZoneHeightFt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Max Load (kg)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="5"
                    required
                    value={zoneMaxLoadKg}
                    onChange={(e) => setZoneMaxLoadKg(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Capacity Equivalent:{' '}
                <strong>{convertedZoneSpecs.litres} Litres</strong> •{' '}
                <strong>{convertedZoneSpecs.kg} kg max load</strong>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowZoneModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={zoneSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {zoneSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {zoneSubmitting ? 'Saving...' : 'Create Zone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default function InventoryCatalogPage() {
  return (
    <ShopShell>
      <InventoryCatalogContent />
    </ShopShell>
  );
}
