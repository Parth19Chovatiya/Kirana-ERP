'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  MapPin,
  ShieldCheck,
  Store,
  Upload,
} from 'lucide-react';
import {
  API_BASE_URL,
  apiRequest,
  uploadShopFile,
} from '@/lib/api';
import { ShopProfileData, ShopShell } from '@/components/ShopShell';

function isImagePath(url: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(url) || url.startsWith('blob:');
}

export default function ShopOnboardingPage() {
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Gujarat');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [kycDocType, setKycDocType] = useState<string>('GUMASTA_SHOP_ACT');
  const [kycDocUrl, setKycDocUrl] = useState<string>('');
  const [kycPreviewUrl, setKycPreviewUrl] = useState<string>('');
  const [shopfrontPhotoUrl, setShopfrontPhotoUrl] = useState<string>('');
  const [shopfrontPreviewUrl, setShopfrontPreviewUrl] = useState<string>('');
  const [taxProfile, setTaxProfile] = useState<
    'UNREGISTERED' | 'COMPOSITION' | 'REGULAR_GST'
  >('UNREGISTERED');
  const [gstin, setGstin] = useState<string>('');
  const [budgetCapInr, setBudgetCapInr] = useState<string>('25000');
  const [warehouseMode, setWarehouseMode] = useState<boolean>(false);
  const [dataOptIn, setDataOptIn] = useState<boolean>(false);
  const [kycTier, setKycTier] = useState<string>('BASIC_UNVERIFIED');

  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function hydrateFromProfile(data: ShopProfileData) {
    const t = data.tenant;
    setShopName(t.shopName);
    setOwnerName(t.ownerName);
    setAddressLine(t.addressLine);
    setPincode(t.pincode);
    setCity(t.city);
    setStateName(t.state);
    setLat(t.lat ?? '');
    setLng(t.lng ?? '');
    setKycDocType(t.kycDocType ?? 'GUMASTA_SHOP_ACT');
    setKycDocUrl(t.kycDocUrl ?? '');
    setShopfrontPhotoUrl(t.shopfrontPhotoUrl ?? '');
    setTaxProfile(t.taxProfile);
    setGstin(t.gstin ?? '');
    setBudgetCapInr(t.budgetCapInr);
    setWarehouseMode(Boolean(t.warehouseMode));
    setDataOptIn(t.dataOptIn);
    setKycTier(t.kycTier);
  }

  useEffect(() => {
    apiRequest<ShopProfileData>('/shop/profile')
      .then(hydrateFromProfile)
      .catch(() => {});
  }, []);

  function detectGps() {
    setError(null);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLat(pos.coords.latitude.toFixed(6));
          setLng(pos.coords.longitude.toFixed(6));
        },
        () => {
          setLat('23.223700');
          setLng('72.650000');
        },
      );
    } else {
      setLat('23.223700');
      setLng('72.650000');
    }
  }

  async function handleFileUpload(
    file: File | undefined,
    target: 'kycDoc' | 'shopfront',
  ) {
    if (!file) return;
    setError(null);
    const localBlob = file.type.startsWith('image/')
      ? URL.createObjectURL(file)
      : '';
    if (target === 'kycDoc' && localBlob) setKycPreviewUrl(localBlob);
    if (target === 'shopfront' && localBlob) setShopfrontPreviewUrl(localBlob);

    setUploadingField(target);
    try {
      const res = await uploadShopFile(file);
      if (target === 'kycDoc') {
        setKycDocUrl(res.url);
      } else {
        setShopfrontPhotoUrl(res.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed');
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ tenant: ShopProfileData['tenant'] }>(
        '/shop/onboarding',
        {
          method: 'PATCH',
          body: JSON.stringify({
            shopName,
            ownerName,
            addressLine,
            pincode,
            city,
            state: stateName,
            lat: lat.trim() ? Number(lat) : null,
            lng: lng.trim() ? Number(lng) : null,
            kycDocType: kycDocType || null,
            kycDocUrl: kycDocUrl.trim() || null,
            shopfrontPhotoUrl: shopfrontPhotoUrl.trim() || null,
            taxProfile,
            gstin: gstin.trim() ? gstin.trim().toUpperCase() : null,
            budgetCapInr: Number(budgetCapInr) || 25000,
            warehouseMode,
            dataOptIn,
          }),
        },
      );
      setKycTier(res.tenant.kycTier);
      setMessage(
        `Saved! KYC tier is ${res.tenant.kycTier} and billing profile is ${res.tenant.taxProfile}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save onboarding');
    } finally {
      setSaving(false);
    }
  }

  const effectiveKycImg =
    kycPreviewUrl ||
    (kycDocUrl.startsWith('/uploads/') && isImagePath(kycDocUrl)
      ? `${API_BASE_URL}${kycDocUrl}`
      : '');

  const effectiveShopfrontImg =
    shopfrontPreviewUrl ||
    (shopfrontPhotoUrl.startsWith('/uploads/') && isImagePath(shopfrontPhotoUrl)
      ? `${API_BASE_URL}${shopfrontPhotoUrl}`
      : '');

  return (
    <ShopShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Shop Profile, KYC &amp; Tax Mode
            </h2>
            <p className="text-sm text-slate-500">
              GSTIN is optional for retailers under ₹40 lakh annual turnover.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-4 w-4" />
            {kycTier}
          </span>
        </div>

        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          {/* Shop Identity & GPS */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-slate-900">
              1. Store Details &amp; GPS Location
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Shop Name
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Owner Name
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Address Line
                </label>
                <input
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Pincode
                </label>
                <input
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  City
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Geo-Tagged Shop Coordinates
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={detectGps}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    Capture GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLat('23.223700');
                      setLng('72.650000');
                    }}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Gandhinagar Preset
                  </button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="Latitude (e.g. 23.223700)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="Longitude (e.g. 72.650000)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </section>

          {/* Lightweight Shop KYC Documents + Thumbnail Previews */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-slate-900">
              2. Lightweight KYC Verification (No GST Required)
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Shop Proof Document Type
                </label>
                <select
                  value={kycDocType}
                  onChange={(e) => setKycDocType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="GUMASTA_SHOP_ACT">Gumasta / Shop Act</option>
                  <option value="FSSAI_BASIC">FSSAI Basic Registration</option>
                  <option value="UDYAM_MSME">Udyam MSME Certificate</option>
                  <option value="UTILITY_BILL">Electricity / Utility Bill</option>
                  <option value="RENT_AGREEMENT">Shop Rent Agreement</option>
                  <option value="GST_CERTIFICATE">GST Certificate</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Auto-Order Budget Cap (₹)
                </label>
                <input
                  type="number"
                  min={1000}
                  value={budgetCapInr}
                  onChange={(e) => setBudgetCapInr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 p-3">
                <div className="mb-1.5 text-xs font-medium text-slate-700">
                  KYC Document File / Photo
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingField === 'kycDoc' ? 'Uploading...' : 'Upload Doc'}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) =>
                      void handleFileUpload(e.target.files?.[0], 'kycDoc')
                    }
                  />
                </label>
                {kycDocUrl && (
                  <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    {effectiveKycImg ? (
                      <img
                        src={effectiveKycImg}
                        alt="KYC Document thumbnail"
                        className="h-14 w-16 rounded border object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded border border-emerald-200 bg-emerald-50 text-emerald-700">
                        <FileText className="h-5 w-5" />
                        <span className="mt-0.5 text-[9px] font-bold">
                          KYC DOC
                        </span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-emerald-700">
                        Verified Upload
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {kycDocUrl}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 p-3">
                <div className="mb-1.5 text-xs font-medium text-slate-700">
                  Geo-Tagged Shopfront Photo
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingField === 'shopfront'
                    ? 'Uploading...'
                    : 'Upload Shopfront Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      void handleFileUpload(e.target.files?.[0], 'shopfront')
                    }
                  />
                </label>
                {shopfrontPhotoUrl && (
                  <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    {effectiveShopfrontImg ? (
                      <img
                        src={effectiveShopfrontImg}
                        alt="Shopfront thumbnail"
                        className="h-14 w-20 rounded border object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-20 shrink-0 flex-col items-center justify-center rounded border border-sky-200 bg-sky-50 text-sky-700">
                        <Store className="h-5 w-5" />
                        <span className="mt-0.5 text-[9px] font-bold">
                          STOREFRONT
                        </span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-emerald-700">
                        Photo Attached
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {shopfrontPhotoUrl}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 3 Legal Tax Profiles */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-semibold text-slate-900">
              3. Legal GST &amp; Billing Profile
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'UNREGISTERED' as const,
                  title: 'Unregistered (< ₹40L)',
                  desc: 'Prints Cash Memo (MRP-inclusive, zero GST lines). No GSTIN needed.',
                },
                {
                  id: 'COMPOSITION' as const,
                  title: 'Composition (₹40L–₹1.5Cr)',
                  desc: 'Prints Bill of Supply (no line-item GST charged to customers).',
                },
                {
                  id: 'REGULAR_GST' as const,
                  title: 'Regular GST',
                  desc: 'Prints GST Tax Invoice with HSN, CGST & SGST breakup.',
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    taxProfile === opt.id
                      ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="taxProfile"
                      checked={taxProfile === opt.id}
                      onChange={() => setTaxProfile(opt.id)}
                    />
                    <span className="text-sm font-semibold text-slate-900">
                      {opt.title}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{opt.desc}</p>
                </label>
              ))}
            </div>

            {taxProfile !== 'UNREGISTERED' && (
              <div className="mt-4">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  15-Character GSTIN{' '}
                  {taxProfile === 'REGULAR_GST' ? '(Required)' : '(Optional)'}
                </label>
                <input
                  type="text"
                  required={taxProfile === 'REGULAR_GST'}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="24AABCP1234F1Z5"
                  className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
            )}
          </section>

          {/* Optional Warehouse Mode Toggle */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={warehouseMode}
                onChange={(e) => setWarehouseMode(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Warehouse Mode (Optional Multi-Rack &amp; Space Bars)
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Keep OFF for normal Kirana shops (uses simple Main Shop +
                  Fridge / Cooler defaults). Turn ON to add custom storage
                  racks/godown bays and view Litres/kg shelf fill bars.
                </p>
              </div>
            </label>
          </section>

          {/* DPDP Opt-In Toggle */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={dataOptIn}
                onChange={(e) => setDataOptIn(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  DPDP Act Explicit Consent — Anonymized Demand Telemetry
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Allow anonymized, PII-stripped item velocity &amp; cold-storage
                  availability signals to be included in pincode clusters (only
                  published when at least 10 opted-in stores exist in the cluster;
                  shop name, phone, margins &amp; customer udhaar are never shared).
                </p>
              </div>
            </label>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Saving Profile...' : 'Save KYC & Tax Profile'}
            </button>
          </div>
        </form>
      </div>
    </ShopShell>
  );
}
