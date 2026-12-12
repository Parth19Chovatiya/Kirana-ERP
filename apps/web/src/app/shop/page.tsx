'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  IndianRupee,
  Snowflake,
  Users,
  Warehouse,
} from 'lucide-react';
import { formatIstDateTime, formatInr, inrToPaise } from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import { ShopProfileData, ShopShell } from '@/components/ShopShell';

interface ZoneCapacityDto {
  id: string;
  name: string;
  zoneType: 'AMBIENT_RACK' | 'COLD_COOLER' | 'FREEZER' | 'GODOWN_FLOOR';
  maxVolumeCc: number;
  maxWeightGrams: number;
  tempMinC: number | null;
  tempMaxC: number | null;
  currentVolumeCc: number;
  currentWeightGrams: number;
  totalUnits: number;
  volumePercent: number;
  weightPercent: number;
  maxUtilizationPercent: number;
  status: 'OK' | 'WARNING' | 'BLOCKED';
  warningMessage: string | null;
}

interface BatchItemDto {
  storageZoneId: string;
  storageZoneName: string;
  variantId: string;
  brand: string;
  productName: string;
  packLabel: string;
  batchNumber: string;
  expiryDate: string | null;
  qtyUnits: number;
  expiryBadge: {
    level: string;
    label: string;
  };
}

interface LedgerRowDto {
  id: string;
  movementType: string;
  qtyDeltaUnits: number;
  batchNumber: string;
  notes: string | null;
  createdAt: string;
  storageZone: { name: string; zoneType: string };
  variant: { brand: string; productName: string; packLabel: string };
}

const ZONE_TYPE_LABEL: Record<ZoneCapacityDto['zoneType'], string> = {
  AMBIENT_RACK: 'Main / Ambient Shelf',
  COLD_COOLER: 'Fridge / Cooler',
  FREEZER: 'Deep Freezer',
  GODOWN_FLOOR: 'Godown Floor',
};

const MOVEMENT_LABEL: Record<string, string> = {
  INWARD_GRN: 'Stock Added',
  POS_SALE: 'POS Sale',
  WEEKLY_COUNT_ADJUSTMENT: 'Shelf Count Fix',
  DAMAGE_EXPIRY: 'Damage / Expiry',
  RETURN_TO_SUPPLIER: 'Returned',
};

function barColor(percent: number): string {
  if (percent >= 100) return 'bg-red-600';
  if (percent > 85) return 'bg-amber-500';
  return 'bg-emerald-600';
}

function formatLitres(cc: number): string {
  return `${(cc / 1000).toFixed(1)} L`;
}

function friendlyExpiryLabel(label: string): string {
  return label.replace('FEFO First', 'Sell First');
}

export default function ShopDashboardPage() {
  const [profile, setProfile] = useState<ShopProfileData | null>(null);
  const [zones, setZones] = useState<ZoneCapacityDto[]>([]);
  const [alerts, setAlerts] = useState<BatchItemDto[]>([]);
  const [ledger, setLedger] = useState<LedgerRowDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<{
        zones: ZoneCapacityDto[];
        alerts: BatchItemDto[];
      }>('/shop/inventory'),
      apiRequest<{ entries: LedgerRowDto[] }>('/shop/ledger'),
    ])
      .then(([inv, led]) => {
        setZones(inv.zones);
        setAlerts(inv.alerts);
        setLedger(led.entries);
      })
      .finally(() => setLoading(false));
  }, []);

  const summary = profile?.dailySummary;
  const warehouseMode = profile?.tenant.warehouseMode ?? false;
  const coldZones = zones.filter(
    (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
  );

  return (
    <ShopShell onProfileLoaded={setProfile}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Daily Kirana Overview
            </h2>
            <p className="text-sm text-slate-500">
              Live sales, low-stock alerts, expiring dairy/food items, and
              customer udhaar at a glance.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop/inventory"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Catalog &amp; Add Stock
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/shop/pos"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Open Fast POS
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 4 Practical Daily Kirana Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/shop/pos"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Today&apos;s Sales (₹)</span>
              <IndianRupee className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary
                ? formatInr(inrToPaise(summary.todaysSalesInr))
                : '₹0.00'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {summary?.todaysBillsCount ?? 0} bill(s) today (IST)
            </div>
          </Link>

          <Link
            href="/shop/inventory?filter=low"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-amber-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Low Stock Count</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary?.lowStockCount ?? 0} items
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Tap to view items needing refill
            </div>
          </Link>

          <a
            href="#expiring-soon"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-rose-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Expiring Soon (Dairy/Food)</span>
              <Clock className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary?.expiringSoonCount ?? alerts.length} batches
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Expiring within 7 days / 48h
            </div>
          </a>

          <Link
            href="/shop/pos"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Udhaar (₹)</span>
              <Users className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">
              {summary
                ? formatInr(inrToPaise(summary.pendingUdhaarInr))
                : '₹0.00'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Across {summary?.udhaarCustomerCount ?? 0} customer(s)
            </div>
          </Link>
        </div>

        {/* Simple Fridge summary when Warehouse Mode is OFF, or Full Zone Bars when Warehouse Mode is ON */}
        {!loading && !warehouseMode && coldZones.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-xs text-sky-900">
            <div className="flex items-center gap-2.5">
              <Snowflake className="h-4 w-4 text-sky-600" />
              <span>
                <strong>{coldZones[0].name}</strong> ({coldZones[0].totalUnits}{' '}
                cold-chain units stored • {coldZones[0].volumePercent}% used)
              </span>
            </div>
            <Link
              href="/shop/onboarding"
              className="font-semibold text-sky-700 hover:underline"
            >
              Need multi-rack tracking? Enable Warehouse Mode →
            </Link>
          </div>
        )}

        {warehouseMode && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Warehouse Mode — Live Rack &amp; Fridge Capacity
                </h3>
                <p className="text-xs text-slate-500">
                  Non-blocking ambient rack tracking plus cold-chain fridge
                  alerts.
                </p>
              </div>
              <Link
                href="/shop/inventory"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Manage Zones &amp; Add Stock →
              </Link>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading storage zones...</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {zones.map((zone) => {
                  const isCold =
                    zone.zoneType === 'COLD_COOLER' ||
                    zone.zoneType === 'FREEZER';
                  return (
                    <div
                      key={zone.id}
                      data-testid={`zone-card-${zone.zoneType}`}
                      className={`rounded-xl border p-4 ${
                        zone.status === 'BLOCKED'
                          ? 'border-red-300 bg-red-50/40'
                          : zone.status === 'WARNING'
                            ? 'border-amber-300 bg-amber-50/40'
                            : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              isCold
                                ? 'bg-sky-100 text-sky-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {isCold ? (
                              <Snowflake className="h-4 w-4" />
                            ) : (
                              <Warehouse className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {zone.name}
                            </div>
                            <div className="text-xs text-slate-500">
                              {ZONE_TYPE_LABEL[zone.zoneType]}
                              {zone.tempMinC !== null && zone.tempMaxC !== null
                                ? ` (${zone.tempMinC}°C to ${zone.tempMaxC}°C)`
                                : ''}
                              {' • '}
                              {zone.totalUnits} units
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            zone.status === 'BLOCKED'
                              ? 'bg-red-100 text-red-700'
                              : zone.status === 'WARNING'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {zone.maxUtilizationPercent}% Used
                        </span>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-slate-600">
                            <span>Shelf Volume</span>
                            <span className="font-medium">
                              {formatLitres(zone.currentVolumeCc)} /{' '}
                              {formatLitres(zone.maxVolumeCc)} (
                              {zone.volumePercent}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full transition-all ${barColor(
                                zone.volumePercent,
                              )}`}
                              style={{
                                width: `${Math.min(100, zone.volumePercent)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex justify-between text-xs text-slate-600">
                            <span>Shelf Load Weight</span>
                            <span className="font-medium">
                              {(zone.currentWeightGrams / 1000).toFixed(2)} /{' '}
                              {(zone.maxWeightGrams / 1000).toFixed(2)} kg (
                              {zone.weightPercent}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full transition-all ${barColor(
                                zone.weightPercent,
                              )}`}
                              style={{
                                width: `${Math.min(100, zone.weightPercent)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Expiring Soon — Sell First */}
          <section
            id="expiring-soon"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Expiring Soon — Sell First
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Earliest expiry batches appear first — POS bills from these
              batches automatically.
            </p>
            {alerts.length === 0 ? (
              <p className="text-sm text-slate-500">
                No batches expiring within 7 days.
              </p>
            ) : (
              <div className="space-y-2.5">
                {alerts.map((item) => (
                  <div
                    key={`${item.storageZoneId}-${item.variantId}-${item.batchNumber}`}
                    className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {item.productName} — {item.packLabel}
                      </div>
                      <div className="text-xs text-slate-600">
                        {item.storageZoneName} • Batch {item.batchNumber} •{' '}
                        <strong>{item.qtyUnits} units</strong>
                      </div>
                      {item.expiryDate && (
                        <div className="text-[11px] text-slate-500">
                          Expires: {formatIstDateTime(item.expiryDate)}
                        </div>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        item.expiryBadge.level === 'EXPIRED'
                          ? 'bg-red-100 text-red-700'
                          : item.expiryBadge.level === 'CRITICAL_48H'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {friendlyExpiryLabel(item.expiryBadge.label)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Stock Activity */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">
              Recent Stock Activity
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Latest stock additions, POS sales, and shelf count updates.
            </p>
            <div className="space-y-2">
              {ledger.slice(0, 8).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {row.variant.productName} ({row.variant.packLabel})
                    </div>
                    <div className="text-slate-500">
                      <span className="font-medium text-slate-700">
                        {MOVEMENT_LABEL[row.movementType] ?? row.movementType}
                      </span>{' '}
                      • {row.storageZone.name} • Batch {row.batchNumber}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatIstDateTime(row.createdAt)}
                    </div>
                  </div>
                  <span
                    className={`rounded-md px-2 py-1 font-mono text-xs font-bold ${
                      row.qtyDeltaUnits > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {row.qtyDeltaUnits > 0
                      ? `+${row.qtyDeltaUnits}`
                      : row.qtyDeltaUnits}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </ShopShell>
  );
}
