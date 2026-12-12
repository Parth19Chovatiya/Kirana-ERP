'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Minus, Plus } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ShopShell } from '@/components/ShopShell';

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

export default function WeeklyStockCountPage() {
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
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPreview();
  }, []);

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
        const raw = closingCounts[key];
        const parsed = Math.max(0, Math.floor(Number(raw ?? l.currentBookQty)));
        return {
          storageZoneId: l.storageZoneId,
          variantId: l.variantId,
          closingQtyUnits: parsed,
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
        `Shelf stock count saved!`,
        `${adjustedItems.length} item(s) updated`,
      ];
      if (cashSaleUnits > 0) {
        parts.push(`${cashSaleUnits} cash/unbilled sale unit(s) recorded`);
      }
      if (surplusUnits > 0) {
        parts.push(`${surplusUnits} surplus unit(s) added`);
      }
      setMessage(parts.join(' • '));
      setNotes('');
      await loadPreview();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save stock count',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ShopShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Weekly Shelf Stock Count
            </h2>
            <p className="text-sm text-slate-500">
              Calculates{' '}
              <strong className="text-slate-700">
                Opening + Stock Added − Closing = Total Sold
              </strong>{' '}
              and updates shelf stock automatically.
            </p>
          </div>
        </div>

        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Zone Filter Pill Bar */}
        {zoneOptions.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedZoneId('ALL')}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                selectedZoneId === 'ALL'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              All Zones ({lines.length})
            </button>
            {zoneOptions.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setSelectedZoneId(z.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  selectedZoneId === z.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {z.name}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          {loading ? (
            <p className="text-sm text-slate-500">Loading stock lines...</p>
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
                      <th className="py-2.5 pr-3 font-semibold">Zone</th>
                      <th className="py-2.5 pr-3 font-semibold">Item</th>
                      <th className="py-2.5 pr-3 text-right font-semibold">
                        Opening
                      </th>
                      <th className="py-2.5 pr-3 text-right font-semibold">
                        Stock Added
                      </th>
                      <th className="py-2.5 pr-3 text-right font-semibold">
                        POS Sold
                      </th>
                      <th className="py-2.5 pr-3 text-right font-semibold">
                        System Stock
                      </th>
                      <th className="py-2.5 pr-3 text-center font-semibold">
                        Closing Count
                      </th>
                      <th className="py-2.5 pr-3 text-right font-semibold">
                        Total Sold
                      </th>
                      <th className="py-2.5 text-right font-semibold">
                        Cash / Unbilled Sales
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleLines.map((line) => {
                      const key = `${line.storageZoneId}::${line.variantId}`;
                      const closingVal = Math.max(
                        0,
                        Number(closingCounts[key] ?? line.currentBookQty),
                      );
                      const impliedTotalSold =
                        line.openingQty + line.inwardQty - closingVal;
                      const delta = closingVal - line.currentBookQty;

                      return (
                        <tr key={key}>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {line.storageZoneName}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">
                            {line.productName} ({line.packLabel})
                          </td>
                          <td className="py-2.5 pr-3 text-right">
                            {line.openingQty}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-emerald-700">
                            +{line.inwardQty}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-slate-600">
                            {line.posSoldQty}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold">
                            {line.currentBookQty}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                aria-label={`Decrease closing count for ${line.productName}`}
                                onClick={() => stepClosing(key, closingVal, -1)}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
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
                                className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center font-semibold"
                              />
                              <button
                                type="button"
                                aria-label={`Increase closing count for ${line.productName}`}
                                onClick={() => stepClosing(key, closingVal, 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold text-slate-900">
                            {impliedTotalSold}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono font-bold ${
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
                  className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  {submitting
                    ? 'Saving Shelf Count...'
                    : 'Save Closing Stock Count'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </ShopShell>
  );
}
