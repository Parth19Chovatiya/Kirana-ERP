'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Minus,
  Plus,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ShopShell, useShopProfile } from '@/components/ShopShell';
import {
  getProductSurfaceBg,
  ProductPackIcon,
} from '@/components/product-icons/ProductPackIcon';

interface StockCountLineDto {
  storageZoneId: string;
  storageZoneName: string;
  zoneType: string;
  variantId: string;
  brand: string;
  productName: string;
  packLabel: string;
  openingQty: number;
  inwardQty: number;
  posSoldQty: number;
  otherDelta: number;
  currentBookQty: number;
}

function WeeklyStockCountContent() {
  const { dataVersion, refreshProfile, notify } = useShopProfile();
  const [lines, setLines] = useState<StockCountLineDto[]>([]);
  const [closingCounts, setClosingCounts] = useState<Record<string, string>>({});
  const [selectedZoneId, setSelectedZoneId] = useState<string>('ALL');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadPreview() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ lines: StockCountLineDto[] }>(
        '/shop/stock-count/preview',
      );
      setLines(res.lines);
      const initial: Record<string, string> = {};
      for (const l of res.lines) {
        initial[`${l.storageZoneId}::${l.variantId}`] = String(l.currentBookQty);
      }
      setClosingCounts(initial);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load stock count rows.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPreview();
  }, [dataVersion]);

  const zoneOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lines) {
      map.set(l.storageZoneId, l.storageZoneName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [lines]);

  const visibleLines = useMemo(() => {
    if (selectedZoneId === 'ALL') return lines;
    return lines.filter((l) => l.storageZoneId === selectedZoneId);
  }, [lines, selectedZoneId]);

  function resolveClosingNumeric(key: string, fallback: number): number {
    const raw = closingCounts[key];
    if (raw === undefined || raw.trim() === '') return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : fallback;
  }

  function stepClosing(key: string, current: number, delta: number) {
    const next = Math.max(0, current + delta);
    setClosingCounts((prev) => ({
      ...prev,
      [key]: String(next),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    try {
      const counts = lines.map((l) => {
        const key = `${l.storageZoneId}::${l.variantId}`;
        return {
          storageZoneId: l.storageZoneId,
          variantId: l.variantId,
          closingQtyUnits: resolveClosingNumeric(key, l.currentBookQty),
        };
      });

      const res = await apiRequest<{
        adjustedLines: Array<{ adjustmentDelta: number }>;
      }>('/shop/stock-count', {
        method: 'POST',
        body: JSON.stringify({
          notes: notes.trim() || undefined,
          counts,
        }),
      });

      const adjustedItems = res.adjustedLines.filter(
        (a) => a.adjustmentDelta !== 0,
      );
      const cashSaleUnits = adjustedItems
        .filter((a) => a.adjustmentDelta < 0)
        .reduce((sum, a) => sum + Math.abs(a.adjustmentDelta), 0);
      const surplusUnits = adjustedItems
        .filter((a) => a.adjustmentDelta > 0)
        .reduce((sum, a) => sum + a.adjustmentDelta, 0);

      const parts = [
        'Shelf stock count saved!',
        `${adjustedItems.length} item(s) updated`,
      ];
      if (cashSaleUnits > 0) {
        parts.push(`${cashSaleUnits} cash/unbilled sale unit(s) recorded`);
      }
      if (surplusUnits > 0) {
        parts.push(`${surplusUnits} surplus unit(s) added`);
      }
      const summaryText = parts.join(' • ');
      setMessage(summaryText);
      notify('success', summaryText);
      setNotes('');
      await Promise.all([loadPreview(), refreshProfile()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save stock count',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Weekly Shelf Stock Count
          </h2>
          <p className="text-sm text-slate-500">
            Calculates{' '}
            <strong className="text-slate-700">
              Opening + Stock Added − Closing = Total Sold
            </strong>{' '}
            and reconciles shelf stock cleanly.
          </p>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          {error}
        </div>
      )}

      {zoneOptions.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedZoneId('ALL')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              selectedZoneId === 'ALL'
                ? 'bg-emeraldDeep text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
            }`}
          >
            All Zones ({lines.length})
          </button>
          {zoneOptions.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setSelectedZoneId(z.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                selectedZoneId === z.id
                  ? 'bg-emeraldDeep text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="glass-card rounded-2xl p-5 sm:p-6"
      >
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            Loading shelf lines...
          </div>
        ) : visibleLines.length === 0 ? (
          <p className="text-sm text-slate-500">
            No stock movements recorded yet for this zone.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-3 font-bold">Zone</th>
                    <th className="py-2.5 pr-3 font-bold">Item</th>
                    <th className="py-2.5 pr-3 text-right font-bold">
                      Opening
                    </th>
                    <th className="py-2.5 pr-3 text-right font-bold">
                      Stock Added
                    </th>
                    <th className="py-2.5 pr-3 text-right font-bold">
                      POS Sold
                    </th>
                    <th className="py-2.5 pr-3 text-right font-bold">
                      System Stock
                    </th>
                    <th className="py-2.5 pr-3 text-center font-bold">
                      Closing Count
                    </th>
                    <th className="py-2.5 pr-3 text-right font-bold">
                      Total Sold
                    </th>
                    <th className="py-2.5 text-right font-bold">
                      Cash / Unbilled Sales
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleLines.map((line) => {
                    const key = `${line.storageZoneId}::${line.variantId}`;
                    const closingVal = resolveClosingNumeric(
                      key,
                      line.currentBookQty,
                    );
                    const impliedTotalSold =
                      line.openingQty + line.inwardQty - closingVal;
                    const delta = closingVal - line.currentBookQty;

                    return (
                      <tr key={key} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          {line.storageZoneName}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <div
                              className={`rounded-lg border p-1 ${getProductSurfaceBg(
                                line,
                              )}`}
                            >
                              <ProductPackIcon item={line} size="xs" />
                            </div>
                            <span className="font-bold text-slate-900">
                              {line.productName} ({line.packLabel})
                            </span>
                          </div>
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right">
                          {line.openingQty}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right font-semibold text-emerald-700">
                          +{line.inwardQty}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right text-slate-600">
                          {line.posSoldQty}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right font-bold text-slate-900">
                          {line.currentBookQty}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              aria-label={`Decrease closing count for ${line.productName}`}
                              onClick={() => stepClosing(key, closingVal, -1)}
                              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={closingCounts[key] ?? ''}
                              onChange={(e) =>
                                setClosingCounts((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="tabular w-16 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-center font-mono text-xs font-extrabold"
                            />
                            <button
                              type="button"
                              aria-label={`Increase closing count for ${line.productName}`}
                              onClick={() => stepClosing(key, closingVal, 1)}
                              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right font-bold text-slate-900">
                          {impliedTotalSold}
                        </td>
                        <td
                          className={`tabular py-2.5 text-right font-mono font-extrabold ${
                            delta < 0
                              ? 'text-rose-600'
                              : delta > 0
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {delta < 0
                            ? `${Math.abs(delta)} sold`
                            : delta > 0
                              ? `+${delta} surplus`
                              : '0'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional audit note (e.g., Sunday closing count)"
                className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-4 w-4" />
                )}
                {submitting
                  ? 'Saving Shelf Count...'
                  : 'Save Closing Stock Count'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

export default function WeeklyStockCountPage() {
  return (
    <ShopShell>
      <WeeklyStockCountContent />
    </ShopShell>
  );
}
