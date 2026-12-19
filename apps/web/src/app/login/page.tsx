'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Lock,
  Phone,
  Sparkles,
  Store,
} from 'lucide-react';
import { apiRequest, setAuthSession, StoredAuthUser } from '@/lib/api';
import { ProductPackIcon } from '@/components/product-icons/ProductPackIcon';

interface AuthResponse {
  accessToken: string;
  user: StoredAuthUser;
}

const SHOW_DEMO_ACCOUNTS =
  process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === 'true';

const LOGIN_SHOWCASE_ITEMS = [
  { brand: 'Cadbury', productName: 'Oreo Original', packLabel: '₹10 Pack' },
  { brand: 'Amul', productName: 'Amul Taaza Milk', packLabel: '500ml Pouch' },
  { brand: 'Parle', productName: 'Parle-G Gold', packLabel: '₹10 Pack' },
  { brand: 'Amul', productName: 'Amul Masti Dahi', packLabel: '400g Cup' },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [identifier, setIdentifier] = useState(
    SHOW_DEMO_ACCOUNTS ? '9876500001' : '',
  );
  const [password, setPassword] = useState(
    SHOW_DEMO_ACCOUNTS ? 'Password@123' : '',
  );

  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [pincode, setPincode] = useState('382010');
  const [city, setCity] = useState('Gandhinagar');
  const [taxProfile, setTaxProfile] = useState<
    'UNREGISTERED' | 'COMPOSITION' | 'REGULAR_GST'
  >('UNREGISTERED');
  const [gstin, setGstin] = useState('');

  async function handleLogin(idOverride?: string, pwOverride?: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: idOverride ?? identifier,
          password: pwOverride ?? password,
        }),
      });
      setAuthSession(res.accessToken, res.user);
      router.push('/shop');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<AuthResponse>('/auth/register-shop', {
        method: 'POST',
        body: JSON.stringify({
          shopName,
          ownerName,
          phone: regPhone,
          password: regPassword,
          addressLine,
          pincode,
          city,
          state: 'Gujarat',
          taxProfile,
          gstin: gstin.trim() || undefined,
        }),
      });
      setAuthSession(res.accessToken, res.user);
      router.push('/shop/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl md:grid-cols-5">
        {/* Left Deep Emerald Panel */}
        <div className="flex flex-col justify-between bg-emeraldDeep p-7 text-white md:col-span-2">
          <div>
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Store className="h-5 w-5" />
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Kirana ERP
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-emerald-100/80">
              Append-only FEFO stock accuracy, cold-chain fridge protection, and
              legal Cash Memo / Bill of Supply / GST Invoice POS built for
              Indian stores.
            </p>

            {/* Shelf Icons Strip */}
            <div className="mt-5 grid grid-cols-4 gap-2 rounded-xl border border-white/10 bg-white/10 p-2.5">
              {LOGIN_SHOWCASE_ITEMS.map((item) => (
                <div
                  key={item.productName}
                  className="flex flex-col items-center rounded-lg bg-white p-1"
                >
                  <ProductPackIcon item={item} size="xs" />
                </div>
              ))}
            </div>
          </div>

          {SHOW_DEMO_ACCOUNTS && (
            <div className="mt-6 space-y-2.5 rounded-xl border border-white/15 bg-white/10 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Demo Shop Accounts
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode('login');
                  setIdentifier('9876500001');
                  setPassword('Password@123');
                  void handleLogin('9876500001', 'Password@123');
                }}
                className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-left transition hover:border-amber-300/60 hover:bg-white/20 disabled:opacity-60"
              >
                <div className="font-display text-xs font-extrabold text-white">
                  Shree Krishna Kirana
                </div>
                <div className="text-[11px] text-emerald-100/75">
                  9876500001 • Gandhinagar 382010 • UNREGISTERED (Cash Memo)
                </div>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode('login');
                  setIdentifier('9876500002');
                  setPassword('Password@123');
                  void handleLogin('9876500002', 'Password@123');
                }}
                className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-left transition hover:border-amber-300/60 hover:bg-white/20 disabled:opacity-60"
              >
                <div className="font-display text-xs font-extrabold text-white">
                  Patel Supermart
                </div>
                <div className="text-[11px] text-emerald-100/75">
                  9876500002 • Ahmedabad 380058 • REGULAR_GST (Tax Invoice)
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Right Form Panel */}
        <div className="p-7 sm:p-8 md:col-span-3">
          <div className="mb-6 flex gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shop Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Shop Onboarding
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLogin();
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mobile Number or Email
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="9876500001"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm font-medium focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-display text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Signing in...' : 'Sign In to Shop ERP'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Shop Name
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Ambica Provision Store"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Bharatbhai Joshi"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    10-digit Mobile
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="9898012345"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Shop Address
                </label>
                <input
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Shop 4, Sector 16 Market"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Pincode
                  </label>
                  <input
                    type="text"
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="382010"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Gandhinagar"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Legal Tax Mode (No GSTIN required under ₹40L turnover)
                </label>
                <select
                  value={taxProfile}
                  onChange={(e) =>
                    setTaxProfile(
                      e.target.value as
                        | 'UNREGISTERED'
                        | 'COMPOSITION'
                        | 'REGULAR_GST',
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="UNREGISTERED">
                    Unregistered (&lt; ₹40L) → Cash Memo (No GSTIN needed)
                  </option>
                  <option value="COMPOSITION">
                    Composition Scheme → Bill of Supply
                  </option>
                  <option value="REGULAR_GST">
                    Regular GST → Full GST Tax Invoice (HSN + CGST/SGST)
                  </option>
                </select>
              </div>

              {taxProfile !== 'UNREGISTERED' && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    GSTIN{' '}
                    {taxProfile === 'REGULAR_GST' ? '(Required)' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    required={taxProfile === 'REGULAR_GST'}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="24AABCP1234F1Z5"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-display text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Creating shop...' : 'Create Shop & Continue'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
