'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  IndianRupee,
  PackagePlus,
  Snowflake,
  TrendingUp,
  Users,
  Warehouse,
} from 'lucide-react';
import { formatInr, formatIstDateTime, inrToPaise } from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import {
  HourlySalesBucket,
  ShopShell,
  useShopProfile,
} from '@/components/ShopShell';
import {
  getProductSurfaceBg,
  ProductPackIcon,
} from '@/components/product-icons/ProductPackIcon';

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
  variant: {
    id?: string;
    eanBarcode?: string;
    brand: string;
    productName: string;
    packLabel: string;
    requiresColdChain?: boolean;
  };
}

interface CustomerDto {
  id: string;
  customerName: string;
  phone: string;
  creditLimit: string;
  udhaarBalanceInr: string;
}

const ZONE_TYPE_LABEL: Record<ZoneCapacityDto['zoneType'], string> = {
  AMBIENT_RACK: 'Ambient Rack',
  COLD_COOLER: 'Fridge / Cooler',
  FREEZER: 'Deep Freezer',
  GODOWN_FLOOR: 'Godown Floor',
};

function barColor(percent: number): string {
  if (percent >= 100) return 'bg-rose-600';
  if (percent > 85) return 'bg-amber-500';
  return 'bg-emerald-600';
}

function formatLitres(cc: number): string {
  return `${(cc / 1000).toFixed(1)} L`;
}

function friendlyExpiryLabel(label: string): string {
  return label.replace('FEFO First', 'Sell First');
}

function formatPlainActivity(row: LedgerRowDto): string {
  const qty = Math.abs(row.qtyDeltaUnits);
  const name = `${row.variant.productName} (${row.variant.packLabel})`;
  if (row.movementType === 'INWARD_GRN') {
    return `Added ${qty} ${name}`;
  }
  if (row.movementType === 'POS_SALE') {
    return `Sold ${qty} ${name}`;
  }
  if (row.movementType === 'WEEKLY_COUNT_ADJUSTMENT') {
    return row.qtyDeltaUnits < 0
      ? `Shelf count sold ${qty} ${name}`
      : `Shelf count +${qty} ${name}`;
  }
  return `${row.movementType} ${qty} ${name}`;
}

function buildSmoothCurvePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    d += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return d;
}

function SalesFlowChart({ hourlySales }: { hourlySales: HourlySalesBucket[] }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const areaGradId = `sales-area-${uid}`;

  if (hourlySales.length === 0) {
    return (
      <div className="mt-4 flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
        <TrendingUp className="h-5 w-5 text-emerald-600/70" />
        <p className="mt-1.5 text-xs font-bold text-slate-700">
          No bills recorded yet today in IST
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Complete a sale in Fast POS to watch hourly revenue build here.
        </p>
      </div>
    );
  }

  const width = 560;
  const height = 180;
  const padX = 44;
  const padTop = 26;
  const baseY = 144;
  const plotW = width - padX * 2;
  const plotH = baseY - padTop;

  const numericValues = hourlySales.map((b) =>
    Math.max(0, Number(b.totalInr) || 0),
  );
  const maxVal = Math.max(...numericValues, 1);

  if (hourlySales.length === 1) {
    const single = hourlySales[0];
    const val = numericValues[0];
    const centerX = width / 2;
    const peakY = baseY - Math.max(20, (val / maxVal) * plotH);
    const areaD = `M ${padX} ${baseY} C ${padX + 70} ${baseY}, ${centerX - 60} ${peakY}, ${centerX} ${peakY} L ${centerX} ${baseY} Z`;
    const strokeD = `M ${padX} ${baseY} C ${padX + 70} ${baseY}, ${centerX - 60} ${peakY}, ${centerX} ${peakY}`;

    return (
      <div className="mt-4 w-full overflow-hidden rounded-xl border border-slate-100 bg-slate-50/70 p-3">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line x1={padX} y1={baseY} x2={width - padX} y2={baseY} stroke="#E2E8F0" strokeDasharray="4 4" />
          <path d={areaD} fill={`url(#${areaGradId})`} />
          <path d={strokeD} fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
          <circle cx={centerX} cy={peakY} r="5.5" fill="#059669" stroke="#FFFFFF" strokeWidth="2.5" />
          <text x={centerX} y={Math.max(16, peakY - 10)} textAnchor="middle" fontSize="11" fontWeight="700" fill="#064E3B">
            ₹{single.totalInr} ({single.billsCount} bill{single.billsCount === 1 ? '' : 's'})
          </text>
          <text x={centerX} y={164} textAnchor="middle" fontSize="11" fontWeight="600" fill="#64748B">
            {single.hourLabel} IST
          </text>
        </svg>
      </div>
    );
  }

  const pts = hourlySales.map((b, idx) => {
    const val = numericValues[idx];
    const x = padX + (idx / (hourlySales.length - 1)) * plotW;
    const y = baseY - (val / maxVal) * plotH;
    return { x, y, bucket: b, val };
  });

  const linePath = buildSmoothCurvePath(pts);
  const firstPt = pts[0];
  const lastPt = pts[pts.length - 1];
  const areaPath = `${linePath} L ${lastPt.x} ${baseY} L ${firstPt.x} ${baseY} Z`;

  return (
    <div className="mt-4 w-full overflow-hidden rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
        <defs>
          <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={baseY} x2={width - padX} y2={baseY} stroke="#E2E8F0" strokeDasharray="4 4" />
        <line x1={padX} y1={padTop + plotH * 0.5} x2={width - padX} y2={padTop + plotH * 0.5} stroke="#F1F5F9" />
        <path d={areaPath} fill={`url(#${areaGradId})`} />
        <path d={linePath} fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
        {pts.map((pt) => (
          <g key={pt.bucket.hour}>
            <circle cx={pt.x} cy={pt.y} r="4.5" fill="#059669" stroke="#FFFFFF" strokeWidth="2" />
            <text x={pt.x} y={Math.max(14, pt.y - 9)} textAnchor="middle" fontSize="10" fontWeight="700" fill="#064E3B">
              ₹{Math.round(pt.val)}
            </text>
            <text x={pt.x} y={164} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748B">
              {pt.bucket.hourLabel}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function ColdChainLiquidGauge({ zone }: { zone: ZoneCapacityDto | null }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `fridge-clip-${uid}`;
  const pct = zone ? Math.min(100, Math.max(0, zone.volumePercent)) : 0;
  const fillTopY = 94 - (pct / 100) * 86;

  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
      <div className="relative h-20 w-20 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <defs>
            <clipPath id={clipId}>
              <circle cx="50" cy="50" r="42" />
            </clipPath>
          </defs>
          <circle cx="50" cy="50" r="44" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="3" />
          <g clipPath={`url(#${clipId})`}>
            <rect x="-10" y={fillTopY} width="220" height="100" fill={pct >= 85 ? '#F59E0B' : '#0284C7'} opacity="0.22" />
            <path
              className="liquid-wave"
              d={`M 0 ${fillTopY} Q 25 ${fillTopY - 5} 50 ${fillTopY} T 100 ${fillTopY} T 150 ${fillTopY} T 200 ${fillTopY} V 110 H 0 Z`}
              fill={pct >= 85 ? '#F59E0B' : '#0284C7'}
              opacity="0.72"
            />
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular font-display text-sm font-extrabold text-slate-900">
            {pct}%
          </span>
          <span className="text-[8px] font-bold uppercase tracking-wider text-sky-800">
            Fridge
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-display text-xs font-extrabold text-slate-900">
            <Snowflake className="h-3.5 w-3.5 text-sky-600" />
            {zone?.name ?? 'Fridge / Cooler'}
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800 ring-1 ring-sky-200">
            {zone?.tempMinC ?? 2}°C–{zone?.tempMaxC ?? 6}°C
          </span>
        </div>
        <p className="tabular text-xs text-slate-600">
          <strong>{zone?.totalUnits ?? 0}</strong> cold unit(s)
          {zone
            ? ` • ${formatLitres(zone.currentVolumeCc)} / ${formatLitres(zone.maxVolumeCc)}`
            : ''}
        </p>
      </div>
    </div>
  );
}

function StorePulseContent() {
  const { profile, dataVersion, openAddStock } = useShopProfile();
  const [zones, setZones] = useState<ZoneCapacityDto[]>([]);
  const [alerts, setAlerts] = useState<BatchItemDto[]>([]);
  const [ledger, setLedger] = useState<LedgerRowDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{
        zones: ZoneCapacityDto[];
        alerts: BatchItemDto[];
      }>('/shop/inventory'),
      apiRequest<{ entries: LedgerRowDto[] }>('/shop/ledger'),
      apiRequest<{ customers: CustomerDto[] }>('/shop/customers'),
    ])
      .then(([inv, led, cust]) => {
        if (!active) return;
        setZones(inv.zones);
        setAlerts(inv.alerts);
        setLedger(led.entries);
        setCustomers(cust.customers);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dataVersion]);

  const summary = profile?.dailySummary;
  const warehouseMode = profile?.tenant.warehouseMode ?? false;
  const coldZones = useMemo(
    () =>
      zones.filter(
        (z) => z.zoneType === 'COLD_COOLER' || z.zoneType === 'FREEZER',
      ),
    [zones],
  );

  const totalPaise = summary ? inrToPaise(summary.todaysSalesInr) : 0;
  const cashPaise = summary ? inrToPaise(summary.cashSalesInr) : 0;
  const upiPaise = summary ? inrToPaise(summary.upiSalesInr) : 0;
  const udhaarPaise = summary ? inrToPaise(summary.udhaarSalesInr) : 0;

  const cashPct = totalPaise > 0 ? Math.round((cashPaise / totalPaise) * 100) : 0;
  const upiPct = totalPaise > 0 ? Math.round((upiPaise / totalPaise) * 100) : 0;
  const udhaarPct =
    totalPaise > 0 ? Math.max(0, 100 - cashPct - upiPct) : 0;

  const topUdhaarCustomers = useMemo(() => {
    return [...customers]
      .filter((c) => inrToPaise(c.udhaarBalanceInr) > 0)
      .sort(
        (a, b) =>
          inrToPaise(b.udhaarBalanceInr) - inrToPaise(a.udhaarBalanceInr),
      )
      .slice(0, 4);
  }, [customers]);

  return (
    <div className="space-y-6">
      {/* Page Title & Primary CTAs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Store Pulse
          </h2>
          <p className="text-sm text-slate-500">
            Daily sales, stock health, expiring dairy/food batches, and Udhaar dues.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAddStock(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
          >
            <PackagePlus className="h-4 w-4 text-emerald-700" />
            + Add Stock
          </button>
          <Link
            href="/shop/pos"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emeraldDeep px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-900"
          >
            Open Fast POS
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Top 4 Bold KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">
              Today&apos;s Sales (₹)
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <div className="tabular mt-2 font-display text-2xl font-extrabold text-slate-900">
            {summary
              ? formatInr(inrToPaise(summary.todaysSalesInr))
              : '₹0.00'}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            {summary?.todaysBillsCount ?? 0} bill(s) in IST
          </div>
          {/* Payment Mix Mini-Bar */}
          <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            {totalPaise > 0 && (
              <>
                <div className="bg-emerald-600" style={{ width: `${cashPct}%` }} />
                <div className="bg-sky-500" style={{ width: `${upiPct}%` }} />
                <div className="bg-amber-500" style={{ width: `${udhaarPct}%` }} />
              </>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-bold text-slate-600">
            <span className="text-emerald-700">
              Cash ₹{summary?.cashSalesInr ?? '0.00'}
            </span>
            <span className="text-sky-700">
              UPI ₹{summary?.upiSalesInr ?? '0.00'}
            </span>
            {udhaarPaise > 0 && (
              <span className="text-amber-700">
                Udhaar ₹{summary?.udhaarSalesInr ?? '0.00'}
              </span>
            )}
          </div>
        </div>

        <Link
          href="/shop/inventory?filter=low"
          className="glass-card rounded-2xl p-4 transition hover:border-amber-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Low Stock</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="tabular mt-2 font-display text-2xl font-extrabold text-slate-900">
            {summary?.lowStockCount ?? 0} SKU(s)
          </div>
          <div className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-amber-700">
            Restock low items <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        <a
          href="#expiring-soon"
          className="glass-card rounded-2xl p-4 transition hover:border-rose-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">
              Expiring Soon
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="tabular mt-2 font-display text-2xl font-extrabold text-slate-900">
            {summary?.expiringSoonCount ?? alerts.length} batch(es)
          </div>
          <div className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-rose-700">
            Sell earliest first <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </a>

        <Link
          href="/shop/pos"
          className="glass-card rounded-2xl p-4 transition hover:border-sky-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">
              Pending Udhaar (₹)
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="tabular mt-2 font-display text-2xl font-extrabold text-slate-900">
            {summary
              ? formatInr(inrToPaise(summary.pendingUdhaarInr))
              : '₹0.00'}
          </div>
          <div className="mt-2 text-xs font-bold text-sky-700">
            Across {summary?.udhaarCustomerCount ?? 0} customer account(s)
          </div>
        </Link>
      </div>

      {/* Row 2: Hourly Sales Curve + Cold-Chain & Expiring Soon */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="glass-card min-w-0 rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900">
                Hourly Sales Curve (IST)
              </h3>
              <p className="text-xs text-slate-500">
                Live counter bill velocity grouped by hour today.
              </p>
            </div>
            <Link
              href="/shop/pos"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              View Recent Bills →
            </Link>
          </div>
          <SalesFlowChart hourlySales={summary?.hourlySales ?? []} />
        </section>

        <section
          id="expiring-soon"
          className="glass-card flex min-w-0 flex-col gap-4 rounded-2xl p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-slate-900">
              Cold-Chain &amp; Expiring Soon
            </h3>
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
              {alerts.length} FEFO alert(s)
            </span>
          </div>

          {!loading && <ColdChainLiquidGauge zone={coldZones[0] ?? null} />}

          {/* Warehouse Mode Conditional Zone Panel */}
          {warehouseMode && (
            <div
              data-testid="warehouse-zone-panel"
              className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                  <Warehouse className="h-3.5 w-3.5 text-emerald-700" />
                  Warehouse Zones
                </span>
                <Link
                  href="/shop/inventory"
                  className="text-[11px] font-bold text-emerald-700 hover:underline"
                >
                  Manage Zones →
                </Link>
              </div>
              {zones.map((zone) => (
                <div
                  key={zone.id}
                  data-testid={`zone-card-${zone.zoneType}`}
                  className="rounded-lg border border-slate-200 bg-white p-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      {zone.name}{' '}
                      <span className="font-normal text-slate-500">
                        ({ZONE_TYPE_LABEL[zone.zoneType]})
                      </span>
                    </span>
                    <span className="tabular font-mono text-[11px] font-bold text-slate-700">
                      {zone.volumePercent}% Vol • {zone.weightPercent}% Wt
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${barColor(
                        zone.maxUtilizationPercent,
                      )}`}
                      style={{
                        width: `${Math.min(100, zone.maxUtilizationPercent)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Expiring Soon List */}
          <div className="space-y-2">
            {loading ? (
              <p className="text-xs text-slate-500">Checking batch expiry...</p>
            ) : alerts.length === 0 ? (
              <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
                No batches expiring within 7 days.
              </p>
            ) : (
              alerts.slice(0, 4).map((b) => (
                <div
                  key={`${b.storageZoneId}-${b.variantId}-${b.batchNumber}`}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`rounded-lg border p-1 ${getProductSurfaceBg(b)}`}
                    >
                      <ProductPackIcon item={b} size="xs" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {b.productName} ({b.packLabel})
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {b.storageZoneName} • {b.qtyUnits} unit(s)
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      b.expiryBadge.level === 'EXPIRED' ||
                      b.expiryBadge.level === 'CRITICAL_48H'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {friendlyExpiryLabel(b.expiryBadge.label)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Recent Store Activity + Pending Udhaar Accounts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="glass-card min-w-0 rounded-2xl p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-slate-900">
              Recent Store Activity
            </h3>
            <Link
              href="/shop/stock-count"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Weekly Shelf Count →
            </Link>
          </div>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500">No stock movements recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {ledger.slice(0, 6).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`rounded-lg border p-1 ${getProductSurfaceBg(
                        row.variant,
                      )}`}
                    >
                      <ProductPackIcon item={row.variant} size="xs" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {formatPlainActivity(row)}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {row.storageZone.name} • {formatIstDateTime(row.createdAt)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`tabular shrink-0 rounded-full px-2.5 py-0.5 font-mono text-xs font-extrabold ${
                      row.qtyDeltaUnits >= 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {row.qtyDeltaUnits > 0
                      ? `+${row.qtyDeltaUnits}`
                      : row.qtyDeltaUnits}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-card min-w-0 rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-slate-900">
              Customer Udhaar Accounts
            </h3>
            <Link
              href="/shop/pos"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Bill Udhaar →
            </Link>
          </div>
          {topUdhaarCustomers.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
              No pending Udhaar balances right now.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topUdhaarCustomers.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {c.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.phone} • Limit ₹{c.creditLimit}
                    </div>
                  </div>
                  <span className="tabular font-mono text-xs font-extrabold text-rose-700">
                    ₹{c.udhaarBalanceInr}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ShopDashboardPage() {
  return (
    <ShopShell>
      <StorePulseContent />
    </ShopShell>
  );
}
