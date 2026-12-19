'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  Loader2,
  LogOut,
  PackagePlus,
  ReceiptIndianRupee,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import {
  apiRequest,
  clearAuthSession,
  getStoredToken,
} from '@/lib/api';
import { AddStockDrawer } from '@/components/AddStockDrawer';

export interface HourlySalesBucket {
  hour: number;
  hourLabel: string;
  totalInr: string;
  billsCount: number;
}

export interface ShopProfileData {
  tenant: {
    id: string;
    shopName: string;
    ownerName: string;
    phone: string;
    addressLine: string;
    pincode: string;
    city: string;
    state: string;
    lat: string | null;
    lng: string | null;
    kycTier: 'BASIC_UNVERIFIED' | 'SHOP_VERIFIED' | 'GST_VERIFIED';
    kycDocType: string | null;
    kycDocUrl: string | null;
    shopfrontPhotoUrl: string | null;
    taxProfile: 'UNREGISTERED' | 'COMPOSITION' | 'REGULAR_GST';
    gstin: string | null;
    budgetCapInr: string;
    warehouseMode: boolean;
    dataOptIn: boolean;
  };
  dailySummary: {
    todaysSalesInr: string;
    todaysBillsCount: number;
    cashSalesInr: string;
    upiSalesInr: string;
    cardSalesInr: string;
    udhaarSalesInr: string;
    hourlySales: HourlySalesBucket[];
    lowStockCount: number;
    expiringSoonCount: number;
    pendingUdhaarInr: string;
    udhaarCustomerCount: number;
  };
  zonesSummary: {
    totalZones: number;
    warningZones: number;
    blockedZones: number;
  };
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

interface ShopProfileContextValue {
  profile: ShopProfileData | null;
  dataVersion: number;
  refreshProfile: () => Promise<ShopProfileData | null>;
  applyProfileUpdate: (next: ShopProfileData) => void;
  toggleWarehouseMode: () => Promise<void>;
  warehouseSaving: boolean;
  openAddStock: (variantId?: string | null) => void;
  notify: (type: ToastMessage['type'], text: string) => void;
}

const ShopProfileContext = createContext<ShopProfileContextValue>({
  profile: null,
  dataVersion: 0,
  refreshProfile: async () => null,
  applyProfileUpdate: () => {},
  toggleWarehouseMode: async () => {},
  warehouseSaving: false,
  openAddStock: () => {},
  notify: () => {},
});

export function useShopProfile() {
  return useContext(ShopProfileContext);
}

const NAV_ITEMS = [
  { href: '/shop', label: 'Pulse', mobileLabel: 'Pulse', icon: LayoutDashboard },
  { href: '/shop/pos', label: 'Fast POS', mobileLabel: 'POS', icon: ReceiptIndianRupee },
  { href: '/shop/inventory', label: 'Stock', mobileLabel: 'Stock', icon: Boxes },
  { href: '/shop/stock-count', label: 'Shelf Count', mobileLabel: 'Count', icon: ClipboardCheck },
  { href: '/shop/onboarding', label: 'Profile', mobileLabel: 'Profile', icon: ShieldCheck },
];

const TAX_SHORT_LABEL: Record<string, string> = {
  UNREGISTERED: 'Cash Memo (<₹40L)',
  COMPOSITION: 'Composition',
  REGULAR_GST: 'Regular GST',
};

const TAX_FULL_LABEL: Record<string, string> = {
  UNREGISTERED: 'TAX: UNREGISTERED <₹40L',
  COMPOSITION: 'TAX: COMPOSITION',
  REGULAR_GST: 'TAX: REGULAR GST',
};

const KYC_PILL_LABEL: Record<string, string> = {
  BASIC_UNVERIFIED: 'BASIC STORE',
  SHOP_VERIFIED: 'VERIFIED STORE',
  GST_VERIFIED: 'GST VERIFIED',
};

function formatLiveIstClock(now: Date = new Date()): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now) + ' IST'
  );
}

export function ShopShell({
  children,
  onProfileLoaded,
}: {
  children: React.ReactNode;
  onProfileLoaded?: (profile: ShopProfileData) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [profile, setProfile] = useState<ShopProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataVersion, setDataVersion] = useState(0);
  const [warehouseSaving, setWarehouseSaving] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [previewFeature, setPreviewFeature] = useState<'suppliers' | 'brand' | null>(null);
  const [istClock, setIstClock] = useState<string>(() => formatLiveIstClock());

  // Global Add Stock Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerVariantId, setDrawerVariantId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIstClock(formatLiveIstClock());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        statusOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setStatusOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [statusOpen]);

  const applyProfileUpdate = useCallback(
    (next: ShopProfileData) => {
      setProfile(next);
      onProfileLoaded?.(next);
    },
    [onProfileLoaded],
  );

  const refreshProfile = useCallback(async (): Promise<ShopProfileData | null> => {
    try {
      const res = await apiRequest<ShopProfileData>('/shop/profile');
      setProfile(res);
      onProfileLoaded?.(res);
      return res;
    } catch {
      return null;
    }
  }, [onProfileLoaded]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.replace('/login');
      return;
    }

    let active = true;
    apiRequest<ShopProfileData>('/shop/profile')
      .then((res) => {
        if (!active) return;
        setProfile(res);
        onProfileLoaded?.(res);
      })
      .catch(() => {
        if (!active) return;
        router.replace('/login');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pathname, router]);

  async function toggleWarehouseMode() {
    if (!profile || warehouseSaving) return;
    const nextValue = !profile.tenant.warehouseMode;
    setWarehouseSaving(true);
    try {
      const res = await apiRequest<{ tenant: ShopProfileData['tenant'] }>(
        '/shop/onboarding',
        {
          method: 'PATCH',
          body: JSON.stringify({
            taxProfile: profile.tenant.taxProfile,
            gstin: profile.tenant.gstin,
            dataOptIn: profile.tenant.dataOptIn,
            warehouseMode: nextValue,
          }),
        },
      );
      const updated: ShopProfileData = {
        ...profile,
        tenant: res.tenant ?? {
          ...profile.tenant,
          warehouseMode: nextValue,
        },
      };
      applyProfileUpdate(updated);
      notify(
        'info',
        `Warehouse Mode turned ${nextValue ? 'ON' : 'OFF'}.`,
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to toggle Warehouse Mode',
      );
      await refreshProfile();
    } finally {
      setWarehouseSaving(false);
    }
  }

  function openAddStock(variantId?: string | null) {
    setDrawerVariantId(variantId ?? null);
    setDrawerOpen(true);
  }

  async function handleStockAdded(result: {
    message: string;
    note: string | null;
  }) {
    notify(
      result.note ? 'warning' : 'success',
      result.note ? `${result.message} (${result.note})` : result.message,
    );
    setDataVersion((v) => v + 1);
    await refreshProfile();
  }

  function handleLogout() {
    clearAuthSession();
    router.replace('/login');
  }

  if (loading && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        <div className="glass-card flex items-center gap-3 rounded-2xl px-5 py-3.5">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Loading store workspace...
        </div>
      </div>
    );
  }

  const tenant = profile?.tenant;

  return (
    <ShopProfileContext.Provider
      value={{
        profile,
        dataVersion,
        refreshProfile,
        applyProfileUpdate,
        toggleWarehouseMode,
        warehouseSaving,
        openAddStock,
        notify,
      }}
    >
      <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-slate-50">
        {/* Crisp Sleek Header */}
        <header className="no-print sticky top-0 z-30 glass-header">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-3.5 sm:px-6">
            {/* Left: Brand Mark + Active Store Identity */}
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/shop"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emeraldDeep text-white shadow-xs transition hover:bg-emerald-900"
              >
                <Store className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="hidden rounded bg-emerald-50 px-1.5 py-0.5 font-display text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 sm:inline-block">
                    Kirana ERP
                  </span>
                  <h1 className="truncate font-display text-sm font-extrabold text-slate-900 sm:text-[15px]">
                    {tenant?.shopName ?? 'Kirana ERP'}
                  </h1>
                </div>
                {tenant && (
                  <p className="truncate text-[11px] font-medium text-slate-500">
                    {tenant.city} • {tenant.pincode}
                  </p>
                )}
              </div>
            </div>

            {/* Center: Clean Desktop Pill Navigation */}
            <nav
              aria-label="Desktop Navigation"
              className="hidden items-center gap-1 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 md:flex"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        active ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Prominent + Add Stock CTA, Single Compact Status Badge & Logout */}
            <div className="relative flex shrink-0 items-center gap-2" ref={popoverRef}>
              <button
                type="button"
                data-testid="global-add-stock-btn"
                onClick={() => openAddStock(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700 active:scale-95"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">+ Add Stock</span>
                <span className="sm:hidden">+ Stock</span>
              </button>

              {tenant && (
                <button
                  type="button"
                  data-testid="store-status-trigger"
                  aria-expanded={statusOpen}
                  aria-label="Store status and Warehouse Mode"
                  onClick={() => setStatusOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      tenant.warehouseMode
                        ? 'bg-emerald-600'
                        : tenant.kycTier === 'BASIC_UNVERIFIED'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                  />
                  <span className="hidden lg:inline">
                    {KYC_PILL_LABEL[tenant.kycTier] ?? 'STORE'} •{' '}
                    {TAX_SHORT_LABEL[tenant.taxProfile] ?? tenant.taxProfile}
                  </span>
                  <span className="lg:hidden">Status</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                      statusOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}

              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:inline-flex"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Logout</span>
              </button>

              {/* Unified Store Status Popover (Desktop & Mobile) */}
              {statusOpen && tenant && (
                <div
                  data-testid="store-status-popover"
                  className="fixed inset-x-3.5 top-[68px] z-50 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div>
                      <div className="font-display text-xs font-extrabold text-slate-900">
                        {tenant.shopName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Owner: {tenant.ownerName} • {tenant.city}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStatusOpen(false)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                        tenant.kycTier === 'BASIC_UNVERIFIED'
                          ? 'bg-amber-50 text-amber-800 ring-amber-200'
                          : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                      }`}
                    >
                      {KYC_PILL_LABEL[tenant.kycTier] ?? tenant.kycTier}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                      {TAX_FULL_LABEL[tenant.taxProfile] ?? tenant.taxProfile}
                    </span>
                    {tenant.dataOptIn && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        DATA REWARDS ACTIVE
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      IST Store Clock
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {istClock}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Warehouse Mode
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Show rack/godown fill bars &amp; zones
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="warehouse-mode-toggle"
                      disabled={warehouseSaving}
                      onClick={() => void toggleWarehouseMode()}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                        tenant.warehouseMode
                          ? 'bg-emeraldDeep text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {warehouseSaving && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {tenant.warehouseMode ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <Link
                      href="/shop/onboarding"
                      onClick={() => setStatusOpen(false)}
                      className="text-xs font-bold text-emerald-700 hover:underline"
                    >
                      Edit Profile &amp; KYC →
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Global Feedback Toast */}
        {toast && (
          <div className="no-print pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
            <div
              role="status"
              data-testid="global-toast"
              className={`pointer-events-auto flex max-w-lg items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-xl ${
                toast.type === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : toast.type === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : toast.type === 'info'
                      ? 'border-sky-300 bg-sky-50 text-sky-900'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-950'
              }`}
            >
              {toast.type === 'error' || toast.type === 'warning' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-2 rounded p-0.5 opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Workspace Main Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-3.5 pb-6 pt-5 sm:px-6">
          {children}
        </main>

        {/* Subtle Phase 2-4 Footer */}
        <footer className="no-print mx-auto w-full max-w-7xl border-t border-slate-200/80 px-3.5 pb-24 pt-4 text-xs text-slate-500 sm:px-6 md:pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Kirana ERP • Append-Only Inventory Ledger &amp; Double-Entry Accounting
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setPreviewFeature('suppliers')}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-emerald-700"
              >
                <Truck className="h-3.5 w-3.5" />
                Verified Suppliers &amp; Auto-PO (Phase 2)
              </button>
              <button
                type="button"
                onClick={() => setPreviewFeature('brand')}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-amber-700"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                DPDP Brand Pulse (Phase 4)
              </button>
            </div>
          </div>
        </footer>

        {/* Mobile Sticky Bottom Glass Bar */}
        <nav
          aria-label="Mobile Navigation"
          className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1.5 py-1.5 backdrop-blur-lg md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </nav>

        {/* Global 2-Tap Add Stock Drawer */}
        <AddStockDrawer
          open={drawerOpen}
          initialVariantId={drawerVariantId}
          warehouseMode={tenant?.warehouseMode ?? false}
          onClose={() => setDrawerOpen(false)}
          onSuccess={(res) => void handleStockAdded(res)}
        />

        {/* Phase 2-4 Roadmap Preview Modal */}
        {previewFeature && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emeraldDeep text-white">
                    {previewFeature === 'suppliers' ? (
                      <Truck className="h-5 w-5" />
                    ) : (
                      <BarChart3 className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                      {previewFeature === 'suppliers'
                        ? 'Phase 2–3 Roadmap Preview'
                        : 'Phase 4 Analytics Preview'}
                    </span>
                    <h3 className="mt-1 font-display text-base font-extrabold text-slate-900">
                      {previewFeature === 'suppliers'
                        ? 'Verified Distributor Refill & Auto-PO'
                        : 'DPDP-Safe FMCG Brand Pulse'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewFeature(null)}
                  className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
                {previewFeature === 'suppliers' ? (
                  <>
                    <p>
                      Phase 2 connects low-stock and FEFO alerts directly to{' '}
                      <strong className="text-slate-900">
                        KYC &amp; FSSAI-verified distributors
                      </strong>{' '}
                      with instant PO inbox sync.
                    </p>
                    <p className="rounded-xl bg-emerald-50 p-3 font-medium text-emerald-900">
                      Live right now:{' '}
                      <strong>
                        {profile?.dailySummary.lowStockCount ?? 0} low-stock SKU(s)
                      </strong>{' '}
                      are tracked in PostgreSQL.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Phase 4 aggregates{' '}
                      <strong className="text-slate-900">
                        opted-in (&ge;10 stores per pincode cluster)
                      </strong>{' '}
                      velocity and cold-storage telemetry with zero PII, margins,
                      or customer Udhaar shared.
                    </p>
                    <p className="rounded-xl bg-amber-50 p-3 font-medium text-amber-900">
                      Your Data Rewards status:{' '}
                      <strong>
                        {tenant?.dataOptIn ? 'OPTED IN' : 'OPTED OUT'}
                      </strong>
                      .
                    </p>
                  </>
                )}
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setPreviewFeature(null)}
                  className="rounded-xl bg-emeraldDeep px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ShopProfileContext.Provider>
  );
}
