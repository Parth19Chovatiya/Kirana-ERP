'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Info,
  Loader2,
  Minus,
  Plus,
  Search,
  Snowflake,
  Warehouse,
  X,
} from 'lucide-react';
import {
  evaluateZoneCapacity,
  formatInr,
  inrToPaise,
  validateColdChainCompatibility,
} from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import {
  getProductSurfaceBg,
  ProductPackIcon,
} from '@/components/product-icons/ProductPackIcon';

export interface DrawerZoneDto {
  id: string;
  name: string;
  zoneType: 'AMBIENT_RACK' | 'COLD_COOLER' | 'FREEZER' | 'GODOWN_FLOOR';
  maxVolumeCc: number;
  maxWeightGrams: number;
  currentVolumeCc: number;
  currentWeightGrams: number;
  volumePercent: number;
  weightPercent: number;
  maxUtilizationPercent: number;
}

export interface DrawerVariantDto {
  id: string;
  brand: string;
  productName: string;
  packLabel: string;
  eanBarcode: string;
  mrpInr: string;
  packWeightGrams: number;
  unitVolumeCc: number;
  unitsPerCase: number;
  shelfLifeDays: number;
  requiresColdChain: boolean;
  totalStockUnits: number;
  isLowStock: boolean;
  category: { id: string; name: string };
}

const ZONE_TYPE_LABEL: Record<DrawerZoneDto['zoneType'], string> = {
  AMBIENT_RACK: 'Ambient / Main Shop',
  COLD_COOLER: 'Fridge / Cooler',
  FREEZER: 'Deep Freezer',
  GODOWN_FLOOR: 'Godown Floor',
};

function getRecommendedZone(
  variant: DrawerVariantDto | null,
  zones: DrawerZoneDto[],
): DrawerZoneDto | undefined {
  if (!variant || zones.length === 0) return zones[0];
  if (variant.requiresColdChain) {
    return (
      zones.find(
        (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
      ) ?? zones[0]
    );
  }
  return (
    zones.find((z) => z.zoneType === 'AMBIENT_RACK') ??
    zones.find((z) => z.zoneType === 'GODOWN_FLOOR') ??
    zones[0]
  );
}

export function AddStockDrawer({
  open,
  initialVariantId,
  warehouseMode,
  onClose,
  onSuccess,
}: {
  open: boolean;
  initialVariantId: string | null;
  warehouseMode: boolean;
  onClose: () => void;
  onSuccess: (result: { message: string; note: string | null; variantName: string; qtyAdded: number }) => void;
}) {
  const [variants, setVariants] = useState<DrawerVariantDto[]>([]);
  const [zones, setZones] = useState<DrawerZoneDto[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [skuPickerOpen, setSkuPickerOpen] = useState(false);
  const [skuSearch, setSkuSearch] = useState('');

  const [entryMode, setEntryMode] = useState<'UNITS' | 'CASES'>('UNITS');
  const [qtyInput, setQtyInput] = useState<string>('20');
  const [unitCostInput, setUnitCostInput] = useState<string>('');
  const [expiryInput, setExpiryInput] = useState<string>('');
  const [batchInput, setBatchInput] = useState<string>('');
  const [zoneId, setZoneId] = useState<string>('');
  const [moreOpen, setMoreOpen] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [softConfirmWarning, setSoftConfirmWarning] = useState<string | null>(
    null,
  );

  // Hydrate catalog + zones whenever drawer opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    setSoftConfirmWarning(null);
    setMoreOpen(warehouseMode);
    setSkuPickerOpen(!initialVariantId);
    setSkuSearch('');
    setLoadingData(true);

    Promise.all([
      apiRequest<{ variants: DrawerVariantDto[] }>('/shop/catalog'),
      apiRequest<{ zones: DrawerZoneDto[] }>('/shop/inventory'),
    ])
      .then(([catRes, invRes]) => {
        if (!active) return;
        setVariants(catRes.variants);
        setZones(invRes.zones);

        const preferred =
          (initialVariantId
            ? catRes.variants.find((v) => v.id === initialVariantId)
            : null) ??
          catRes.variants.find((v) => v.isLowStock) ??
          catRes.variants[0] ??
          null;

        if (preferred) {
          applyVariantDefaults(preferred, invRes.zones);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load catalog for Add Stock.',
        );
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [open, initialVariantId, warehouseMode]);

  function applyVariantDefaults(
    variant: DrawerVariantDto,
    availableZones: DrawerZoneDto[],
  ) {
    setSelectedVariantId(variant.id);
    setEntryMode('UNITS');
    setQtyInput('20');
    setUnitCostInput(((Number(variant.mrpInr) || 0) * 0.85).toFixed(2));
    const defaultExp = new Date(
      Date.now() + variant.shelfLifeDays * 24 * 60 * 60 * 1000,
    );
    setExpiryInput(defaultExp.toISOString().slice(0, 10));
    setBatchInput('');
    setError(null);
    setSoftConfirmWarning(null);

    const bestZone = getRecommendedZone(variant, availableZones);
    setZoneId(bestZone?.id ?? '');
  }

  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) ?? null,
    [variants, selectedVariantId],
  );

  const filteredSkus = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.productName.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        v.packLabel.toLowerCase().includes(q) ||
        v.eanBarcode.includes(q),
    );
  }, [variants, skuSearch]);

  const numericQty = useMemo(() => {
    const parsed = Math.floor(Number(qtyInput) || 0);
    return Math.max(0, parsed);
  }, [qtyInput]);

  const effectiveAddUnits = useMemo(() => {
    if (!selectedVariant) return 0;
    return entryMode === 'CASES'
      ? numericQty * selectedVariant.unitsPerCase
      : numericQty;
  }, [selectedVariant, entryMode, numericQty]);

  const totalCostPaise = useMemo(() => {
    if (!selectedVariant || effectiveAddUnits <= 0) return 0;
    try {
      const cleanCost = unitCostInput.trim();
      const unitPaise = cleanCost
        ? inrToPaise(cleanCost)
        : Math.max(
            100,
            Math.round((inrToPaise(selectedVariant.mrpInr) * 85) / 100),
          );
      return unitPaise * effectiveAddUnits;
    } catch {
      return 0;
    }
  }, [selectedVariant, unitCostInput, effectiveAddUnits]);

  const zonePreview = useMemo(() => {
    if (!selectedVariant || !zoneId) return null;
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone) return null;
    const coldCheck = validateColdChainCompatibility(
      selectedVariant.requiresColdChain,
      zone.zoneType,
    );
    const capacity = evaluateZoneCapacity({
      maxVolumeCc: zone.maxVolumeCc,
      maxWeightGrams: zone.maxWeightGrams,
      currentVolumeCc: zone.currentVolumeCc,
      currentWeightGrams: zone.currentWeightGrams,
      addVolumeCc: effectiveAddUnits * selectedVariant.unitVolumeCc,
      addWeightGrams: effectiveAddUnits * selectedVariant.packWeightGrams,
    });
    return { zone, coldCheck, capacity };
  }, [selectedVariant, zoneId, effectiveAddUnits, zones]);

  function handleSelectSku(variant: DrawerVariantDto) {
    applyVariantDefaults(variant, zones);
    setSkuPickerOpen(false);
  }

  function handleQuickChip(addAmount: number, asCase = false) {
    setError(null);
    setSoftConfirmWarning(null);
    if (!selectedVariant) return;
    if (asCase) {
      if (entryMode === 'CASES') {
        setQtyInput(String(Math.max(1, numericQty + 1)));
      } else {
        setQtyInput(String(numericQty + selectedVariant.unitsPerCase));
      }
      return;
    }
    if (entryMode === 'CASES') {
      setEntryMode('UNITS');
      setQtyInput(String(addAmount));
    } else {
      setQtyInput(String(numericQty + addAmount));
    }
  }

  async function handleSubmit(e: React.FormEvent | null, confirmOverride = false) {
    if (e) e.preventDefault();
    if (!selectedVariant) {
      setError('Please select a product first.');
      return;
    }
    if (effectiveAddUnits <= 0) {
      setError('Quantity must be at least 1 unit.');
      return;
    }

    setError(null);
    if (!confirmOverride) {
      setSoftConfirmWarning(null);
    }
    setSubmitting(true);

    try {
      const payload = {
        storageZoneId: zoneId || undefined,
        variantId: selectedVariant.id,
        qtyUnits: effectiveAddUnits,
        batchNumber: batchInput.trim() || undefined,
        expiryDate: expiryInput.trim() || null,
        unitCostInr: unitCostInput.trim() || undefined,
        confirmOverride,
      };

      const res = await apiRequest<{
        requiresConfirmation?: boolean;
        warningMessage: string | null;
      }>('/shop/inventory/grn', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.requiresConfirmation && res.warningMessage) {
        setSoftConfirmWarning(res.warningMessage);
        return;
      }

      const newStock = selectedVariant.totalStockUnits + effectiveAddUnits;
      onSuccess({
        variantName: selectedVariant.productName,
        qtyAdded: effectiveAddUnits,
        note: res.warningMessage,
        message: `Added ${effectiveAddUnits} × ${selectedVariant.productName} (${selectedVariant.packLabel}) — New Stock: ${newStock}`,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save stock batch.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add Stock Drawer"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="font-display text-lg font-extrabold text-slate-900">
              Add Stock
            </h3>
            <p className="text-xs text-slate-500">
              2-tap stock inward • FEFO batch &amp; cold-chain auto-routed
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Add Stock Drawer"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {loadingData && variants.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Loading store catalog...
            </div>
          ) : (
            <>
              {/* Active SKU Card + Toggle Picker */}
              {selectedVariant && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border p-1 ${getProductSurfaceBg(
                          selectedVariant,
                        )}`}
                      >
                        <ProductPackIcon item={selectedVariant} size="sm" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-extrabold text-slate-900">
                          {selectedVariant.productName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{selectedVariant.packLabel}</span>
                          <span>•</span>
                          <span className="font-mono font-bold text-slate-800">
                            MRP ₹{selectedVariant.mrpInr}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              selectedVariant.isLowStock
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {selectedVariant.totalStockUnits} in stock
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSkuPickerOpen((v) => !v)}
                      className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
                    >
                      {skuPickerOpen ? 'Hide List' : 'Switch SKU'}
                    </button>
                  </div>
                </div>
              )}

              {/* Visual SKU Picker */}
              {(skuPickerOpen || !selectedVariant) && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={skuSearch}
                      onChange={(e) => setSkuSearch(e.target.value)}
                      placeholder="Search product, brand or pack..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto pr-1">
                    {filteredSkus.map((v) => {
                      const active = v.id === selectedVariantId;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleSelectSku(v)}
                          className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 text-left transition ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70'
                              : 'border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={`rounded-lg border p-0.5 ${getProductSurfaceBg(
                                v,
                              )}`}
                            >
                              <ProductPackIcon item={v} size="xs" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900">
                                {v.productName} ({v.packLabel})
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {v.brand} • {v.requiresColdChain ? 'Cold Chain' : 'Main Shop'}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-mono text-xs font-extrabold text-slate-900">
                              ₹{v.mrpInr}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              {v.totalStockUnits} left
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedVariant && (
                <form
                  id="global-add-stock-form"
                  onSubmit={(e) => void handleSubmit(e, false)}
                  className="space-y-4"
                >
                  {/* Packets vs Cases Toggle */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Unit Type
                      </label>
                      <span className="tabular font-mono text-xs font-extrabold text-emerald-700">
                        = {effectiveAddUnits} packs total
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEntryMode('UNITS');
                          setQtyInput('20');
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-bold transition ${
                          entryMode === 'UNITS'
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Packets
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEntryMode('CASES');
                          setQtyInput('1');
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className={`rounded-lg py-2 text-xs font-bold transition ${
                          entryMode === 'CASES'
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Cases / Crates (×{selectedVariant.unitsPerCase})
                      </button>
                    </div>
                  </div>

                  {/* Quick-Tap Chips & Large Touch Stepper */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {[10, 20, 50].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => handleQuickChip(amt)}
                          className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-95"
                        >
                          +{amt}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => handleQuickChip(1, true)}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 active:scale-95"
                      >
                        +1 Case (×{selectedVariant.unitsPerCase})
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease stock quantity"
                        onClick={() => {
                          setQtyInput(String(Math.max(1, numericQty - 1)));
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        required
                        aria-label="Add stock quantity"
                        value={qtyInput}
                        onChange={(e) => {
                          setQtyInput(e.target.value);
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className="tabular h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-center font-mono text-base font-extrabold text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase stock quantity"
                        onClick={() => {
                          setQtyInput(String(numericQty + 1));
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Expiry Date & Cost per Unit */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Expiry ({selectedVariant.shelfLifeDays}d default)
                      </label>
                      <input
                        type="date"
                        value={expiryInput}
                        onChange={(e) => {
                          setExpiryInput(e.target.value);
                          setError(null);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Purchase Cost / Unit (₹)
                      </label>
                      <input
                        type="text"
                        value={unitCostInput}
                        onChange={(e) => {
                          setUnitCostInput(e.target.value);
                          setError(null);
                        }}
                        placeholder="Auto 85% MRP"
                        className="tabular w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Storage Zone shown openly when Warehouse Mode is ON */}
                  {warehouseMode && (
                    <div>
                      <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        {selectedVariant.requiresColdChain ? (
                          <Snowflake className="h-3.5 w-3.5 text-sky-600" />
                        ) : (
                          <Warehouse className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        Storage Zone
                      </label>
                      <select
                        value={zoneId}
                        onChange={(e) => {
                          setZoneId(e.target.value);
                          setError(null);
                          setSoftConfirmWarning(null);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                      >
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name} ({ZONE_TYPE_LABEL[z.zoneType]} —{' '}
                            {z.volumePercent}% full)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Expandable More Options (Batch / Zone) */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setMoreOpen((v) => !v)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-bold text-slate-700"
                    >
                      <span>More options (Batch{!warehouseMode ? ' / Zone' : ''})</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          moreOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {moreOpen && (
                      <div className="space-y-3 border-t border-slate-200 px-3.5 py-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Batch Number (optional — auto-generated if blank)
                          </label>
                          <input
                            type="text"
                            value={batchInput}
                            onChange={(e) => {
                              setBatchInput(e.target.value);
                              setError(null);
                            }}
                            placeholder="Auto: BATCH-YYYYMMDD-XXXX"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold"
                          />
                        </div>

                        {!warehouseMode && (
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-slate-600">
                              Storage Destination (Auto-routed)
                            </label>
                            <select
                              value={zoneId}
                              onChange={(e) => {
                                setZoneId(e.target.value);
                                setError(null);
                                setSoftConfirmWarning(null);
                              }}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                            >
                              {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.name} ({ZONE_TYPE_LABEL[z.zoneType]})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Cold-Chain Advisory OR Warehouse Info Note */}
                  {zonePreview &&
                    selectedVariant.requiresColdChain &&
                    (!zonePreview.coldCheck.valid ||
                      zonePreview.capacity.status === 'BLOCKED') && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          {!zonePreview.coldCheck.valid
                            ? `${zonePreview.zone.name} is ambient — Fridge / Cooler is recommended for dairy/cold items.`
                            : `Fridge fill projected at ${zonePreview.capacity.volumePercent}% Vol / ${zonePreview.capacity.weightPercent}% Wt.`}
                        </span>
                      </div>
                    )}

                  {zonePreview &&
                    !selectedVariant.requiresColdChain &&
                    warehouseMode &&
                    zonePreview.capacity.status !== 'OK' && (
                      <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                        <span>
                          Shelf fill projected at{' '}
                          {zonePreview.capacity.maxUtilizationPercent}% (ambient
                          stock is never blocked).
                        </span>
                      </div>
                    )}
                </form>
              )}
            </>
          )}
        </div>

        {/* Sticky Bottom Summary + Alerts + Submit */}
        <div className="space-y-3 border-t border-slate-200 bg-slate-50/90 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {softConfirmWarning && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{softConfirmWarning}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSoftConfirmWarning(null)}
                  className="flex-1 rounded-lg border border-amber-300 bg-white py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  Change Zone / Qty
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit(null, true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 py-1.5 text-xs font-extrabold text-white hover:bg-amber-700"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm &amp; Add Anyway
                </button>
              </div>
            </div>
          )}

          {selectedVariant && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs text-emerald-950">
              Adding <strong className="font-mono">{effectiveAddUnits}</strong>{' '}
              packs of <strong>{selectedVariant.productName}</strong> → New
              Stock:{' '}
              <strong className="font-mono">
                {selectedVariant.totalStockUnits + effectiveAddUnits}
              </strong>{' '}
              | Total Cost:{' '}
              <strong className="font-mono">{formatInr(totalCostPaise)}</strong>
            </div>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="global-add-stock-form"
              disabled={!selectedVariant || submitting || effectiveAddUnits <= 0}
              className="inline-flex flex-[1.5] items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Adding Stock...' : 'Confirm & Add Stock'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
