'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Boxes,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  ReceiptIndianRupee,
  ShieldCheck,
  Store,
} from 'lucide-react';
import {
  apiRequest,
  clearAuthSession,
  getStoredToken,
} from '@/lib/api';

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

const NAV_ITEMS = [
  { href: '/shop', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { href: '/shop/inventory', label: 'Stock & Space', mobileLabel: 'Stock', icon: Boxes },
  { href: '/shop/pos', label: 'POS Billing', mobileLabel: 'POS', icon: ReceiptIndianRupee },
  { href: '/shop/stock-count', label: 'Shelf Count', mobileLabel: 'Count', icon: ClipboardCheck },
  { href: '/shop/onboarding', label: 'Shop Profile', mobileLabel: 'Profile', icon: ShieldCheck },
];

const TAX_LABEL: Record<string, string> = {
  UNREGISTERED: 'Unregistered • Cash Memo',
  COMPOSITION: 'Composition • Bill of Supply',
  REGULAR_GST: 'Regular GST • Tax Invoice',
};

export function ShopShell({
  children,
  onProfileLoaded,
}: {
  children: React.ReactNode;
  onProfileLoaded?: (profile: ShopProfileData) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<ShopProfileData | null>(null);
  const [loading, setLoading] = useState(true);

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

  function handleLogout() {
    clearAuthSession();
    router.replace('/login');
  }

  if (loading && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading shop workspace...
      </div>
    );
  }

  const tenant = profile?.tenant;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">
                  {tenant?.shopName ?? 'Kirana ERP'}
                </h1>
                {tenant && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                    {tenant.kycTier.replace('_', ' ')}
                  </span>
                )}
              </div>
              {tenant && (
                <p className="text-xs text-slate-500">
                  {tenant.ownerName} • {tenant.city} ({tenant.pincode}) •{' '}
                  <span className="font-medium text-slate-700">
                    {TAX_LABEL[tenant.taxProfile] ?? tenant.taxProfile}
                  </span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>

        <nav className="mx-auto hidden max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6 md:pb-8">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'text-emerald-600' : ''}`} />
              <span>{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
