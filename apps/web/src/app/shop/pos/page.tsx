'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ReceiptIndianRupee,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  calculateInvoiceTotals,
  formatInr,
  formatIstDateTime,
  inrToPaise,
  paiseToInrString,
  TaxProfileValue,
} from '@kirana-erp/shared';
import { apiRequest } from '@/lib/api';
import { ShopProfileData, ShopShell } from '@/components/ShopShell';

interface CatalogVariantDto {
  id: string;
  brand: string;
  productName: string;
  packLabel: string;
  eanBarcode: string;
  mrpInr: string;
  gstRatePercent: string;
  hsnCode: string;
  requiresColdChain: boolean;
  totalStockUnits: number;
  category: { id: string; name: string };
}

interface CustomerDto {
  id: string;
  customerName: string;
  phone: string;
  creditLimit: string;
  udhaarBalanceInr: string;
}

interface ReceiptInvoiceDto {
  id: string;
  invoiceNumber: string;
  invoiceType: 'CASH_MEMO' | 'BILL_OF_SUPPLY' | 'GST_TAX_INVOICE';
  paymentMode: string;
  subtotalInr: string;
  gstAmountInr: string;
  cgstTotalInr: string;
  sgstTotalInr: string;
  totalAmountInr: string;
  createdAt: string;
  shop: {
    shopName: string;
    ownerName: string;
    phone: string;
    addressLine: string;
    city: string;
    state: string;
    pincode: string;
    taxProfile: TaxProfileValue;
    gstin: string | null;
  };
  customer: { id: string; customerName: string; phone: string } | null;
  items: Array<{
    id: string;
    brand: string;
    productName: string;
    packLabel: string;
    hsnCode: string;
    qtyUnits: number;
    unitPriceInr: string;
    gstRatePercent: string;
    taxableValueInr: string;
    cgstInr: string;
    sgstInr: string;
    lineTotalInr: string;
  }>;
}

interface CartItem {
  variant: CatalogVariantDto;
  qtyUnits: number;
}

const RECEIPT_TITLE: Record<ReceiptInvoiceDto['invoiceType'], string> = {
  CASH_MEMO: 'CASH MEMO',
  BILL_OF_SUPPLY: 'BILL OF SUPPLY',
  GST_TAX_INVOICE: 'GST TAX INVOICE',
};

function shortRupees(mrpInr: string): string {
  return mrpInr.endsWith('.00') ? mrpInr.slice(0, -3) : mrpInr;
}

function buildWhatsAppShareUrl(receipt: ReceiptInvoiceDto): string {
  const lines = [
    `*${receipt.shop.shopName}* — ${RECEIPT_TITLE[receipt.invoiceType]}`,
    `Bill #: ${receipt.invoiceNumber}`,
    `Date: ${formatIstDateTime(receipt.createdAt)}`,
    `Payment: ${receipt.paymentMode}`,
    '---',
    ...receipt.items.map(
      (i) =>
        `${i.productName} (${i.packLabel}) × ${i.qtyUnits} = ₹${i.lineTotalInr}`,
    ),
    '---',
    `Total Payable: ₹${receipt.totalAmountInr}`,
  ];
  const text = encodeURIComponent(lines.join('\n'));
  const phonePrefix = receipt.customer?.phone
    ? `91${receipt.customer.phone}`
    : '';
  return `https://wa.me/${phonePrefix}?text=${text}`;
}

export default function PosBillingPage() {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [profile, setProfile] = useState<ShopProfileData | null>(null);
  const [variants, setVariants] = useState<CatalogVariantDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [invoices, setInvoices] = useState<ReceiptInvoiceDto[]>([]);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<
    'CASH' | 'UPI' | 'CARD' | 'UDHAAR' | 'SPLIT'
  >('CASH');

  // Cash tender & Split payment state
  const [cashTendered, setCashTendered] = useState<string>('');
  const [splitCashInr, setSplitCashInr] = useState<string>('');
  const [splitUpiInr, setSplitUpiInr] = useState<string>('');

  // Udhaar inline customer selector/creator state
  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState('');
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptInvoiceDto | null>(
    null,
  );

  async function loadPosData() {
    const [catRes, custRes, invRes] = await Promise.all([
      apiRequest<{ variants: CatalogVariantDto[] }>('/shop/catalog'),
      apiRequest<{ customers: CustomerDto[] }>('/shop/customers'),
      apiRequest<{ invoices: ReceiptInvoiceDto[] }>('/shop/pos/invoices'),
    ]);
    setVariants(catRes.variants);
    setCustomers(custRes.customers);
    setInvoices(invRes.invoices);
  }

  useEffect(() => {
    void loadPosData();
  }, []);

  const categoryNames = useMemo(() => {
    return Array.from(new Set(variants.map((v) => v.category.name))).sort();
  }, [variants]);

  const cartQtyMap = useMemo(() => {
    return new Map(cart.map((c) => [c.variant.id, c.qtyUnits]));
  }, [cart]);

  const filteredVariants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return variants.filter((v) => {
      if (selectedCategory !== 'ALL' && v.category.name !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        v.productName.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        v.packLabel.toLowerCase().includes(q) ||
        v.eanBarcode.includes(q)
      );
    });
  }, [variants, query, selectedCategory]);

  function addToCart(variant: CatalogVariantDto) {
    setError(null);
    if (variant.totalStockUnits <= 0) {
      setError(`${variant.productName} (${variant.packLabel}) is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.variant.id === variant.id);
      if (existing) {
        if (existing.qtyUnits >= variant.totalStockUnits) return prev;
        return prev.map((c) =>
          c.variant.id === variant.id ? { ...c, qtyUnits: c.qtyUnits + 1 } : c,
        );
      }
      return [...prev, { variant, qtyUnits: 1 }];
    });
  }

  function updateQty(variantId: string, nextQty: number) {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.variant.id !== variantId) return c;
          const clamped = Math.min(nextQty, c.variant.totalStockUnits);
          return { ...c, qtyUnits: clamped };
        })
        .filter((c) => c.qtyUnits > 0),
    );
  }

  function handleBarcodeOrSearchEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;

    const exactBarcode = variants.find((v) => v.eanBarcode === raw);
    const target =
      exactBarcode ?? (filteredVariants.length === 1 ? filteredVariants[0] : null);
    if (target) {
      addToCart(target);
      setQuery('');
      searchInputRef.current?.focus();
    }
  }

  const taxProfile: TaxProfileValue =
    profile?.tenant.taxProfile ?? 'UNREGISTERED';

  const cartTotals = useMemo(() => {
    return calculateInvoiceTotals(
      cart.map((c) => ({
        qtyUnits: c.qtyUnits,
        unitPricePaise: inrToPaise(c.variant.mrpInr),
        gstRatePercent: Number(c.variant.gstRatePercent),
      })),
      taxProfile,
    );
  }, [cart, taxProfile]);

  // Keep split default synced when switching to SPLIT or when cart total changes
  useEffect(() => {
    if (paymentMode === 'SPLIT') {
      const totalStr = paiseToInrString(cartTotals.totalAmountPaise);
      if (!splitCashInr && !splitUpiInr) {
        const halfPaise = Math.floor(cartTotals.totalAmountPaise / 2);
        setSplitCashInr(paiseToInrString(halfPaise));
        setSplitUpiInr(paiseToInrString(cartTotals.totalAmountPaise - halfPaise));
      } else if (splitCashInr) {
        try {
          const cashPaise = Math.min(
            cartTotals.totalAmountPaise,
            Math.max(0, inrToPaise(splitCashInr)),
          );
          setSplitUpiInr(
            paiseToInrString(cartTotals.totalAmountPaise - cashPaise),
          );
        } catch {
          setSplitUpiInr(totalStr);
        }
      }
    }
  }, [cartTotals.totalAmountPaise, paymentMode]);

  const cashTenderEval = useMemo(() => {
    if (!cashTendered.trim()) return null;
    try {
      const tenderedPaise = inrToPaise(cashTendered);
      const diffPaise = tenderedPaise - cartTotals.totalAmountPaise;
      return {
        tenderedPaise,
        diffPaise,
        isSufficient: diffPaise >= 0,
      };
    } catch {
      return null;
    }
  }, [cashTendered, cartTotals.totalAmountPaise]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.phone === selectedCustomerPhone) ?? null,
    [customers, selectedCustomerPhone],
  );

  const udhaarSummary = useMemo(() => {
    if (!selectedCustomer) return null;
    const balancePaise = inrToPaise(selectedCustomer.udhaarBalanceInr);
    const limitPaise = inrToPaise(selectedCustomer.creditLimit);
    const availablePaise = Math.max(0, limitPaise - balancePaise);
    const exceedsCredit = cartTotals.totalAmountPaise > availablePaise;
    return { balancePaise, limitPaise, availablePaise, exceedsCredit };
  }, [selectedCustomer, cartTotals.totalAmountPaise]);

  async function handleCreateInlineCustomer() {
    setError(null);
    setCreatingCustomer(true);
    try {
      const res = await apiRequest<{ customer: CustomerDto }>('/shop/customers', {
        method: 'POST',
        body: JSON.stringify({
          customerName: newCustomerName,
          phone: newCustomerPhone,
        }),
      });
      await loadPosData();
      setSelectedCustomerPhone(res.customer.phone);
      setShowNewCustomerForm(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add customer');
    } finally {
      setCreatingCustomer(false);
    }
  }

  async function handleCompleteSale() {
    if (cart.length === 0) return;
    setError(null);

    if (paymentMode === 'UDHAAR' && !selectedCustomerPhone) {
      setError('Select or create an Udhaar customer before completing sale.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ invoice: ReceiptInvoiceDto }>(
        '/shop/pos/bill',
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMode,
            ...(paymentMode === 'SPLIT'
              ? {
                  splitCashInr: splitCashInr || '0.00',
                  splitUpiInr: splitUpiInr || '0.00',
                }
              : {}),
            customerPhone:
              paymentMode === 'UDHAAR' ? selectedCustomerPhone : undefined,
            customerName:
              paymentMode === 'UDHAAR'
                ? selectedCustomer?.customerName
                : undefined,
            items: cart.map((c) => ({
              variantId: c.variant.id,
              qtyUnits: c.qtyUnits,
            })),
          }),
        },
      );
      setCart([]);
      setCashTendered('');
      setSplitCashInr('');
      setSplitUpiInr('');
      setActiveReceipt(res.invoice);
      await loadPosData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Billing failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ShopShell onProfileLoaded={setProfile}>
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Fast Counter POS Billing
            </h2>
            <p className="text-sm text-slate-500">
              Active Receipt Mode:{' '}
              <strong className="text-slate-900">
                {RECEIPT_TITLE[cartTotals.invoiceType]}
              </strong>{' '}
              ({taxProfile}) • Earliest-expiry stock deducted first
            </p>
          </div>
        </div>

        <div className="no-print grid gap-6 lg:grid-cols-12">
          {/* Left: Search, Category Chips & Product Quick Grid */}
          <div className="space-y-4 lg:col-span-7">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleBarcodeOrSearchEnter}
                placeholder="Search item or scan EAN barcode + press Enter..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Quick Category Filter Chips */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                All Items
              </button>
              {categoryNames.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {filteredVariants.map((v) => {
                const inCartQty = cartQtyMap.get(v.id) ?? 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={v.totalStockUnits <= 0}
                    onClick={() => addToCart(v)}
                    className={`relative flex flex-col justify-between rounded-xl border p-3.5 text-left shadow-sm transition hover:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 ${
                      inCartQty > 0
                        ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold uppercase text-emerald-700">
                          {v.brand} • {v.category.name}
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {v.productName} — ₹{shortRupees(v.mrpInr)}
                        </div>
                        <div className="text-xs text-slate-600">
                          {v.packLabel}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">
                          ₹{v.mrpInr}
                        </span>
                        {inCartQty > 0 && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                            ×{inCartQty} in cart
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex w-full items-center justify-between text-xs text-slate-500">
                      <span>Avail: {v.totalStockUnits} units</span>
                      <span className="font-semibold text-emerald-700">
                        Tap to +1
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Cart & Payment */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ReceiptIndianRupee className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Current Bill
                </h3>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {RECEIPT_TITLE[cartTotals.invoiceType]}
              </span>
            </div>

            {error && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {cart.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                Tap products on the left or scan barcode + Enter.
              </p>
            ) : (
              <div className="space-y-3">
                {cart.map((c) => (
                  <div
                    key={c.variant.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {c.variant.productName} ({c.variant.packLabel})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        ₹{c.variant.mrpInr} × {c.qtyUnits} (Max{' '}
                        {c.variant.totalStockUnits})
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${c.variant.productName}`}
                        onClick={() => updateQty(c.variant.id, c.qtyUnits - 1)}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={c.variant.totalStockUnits}
                        value={c.qtyUnits}
                        onChange={(e) =>
                          updateQty(c.variant.id, Number(e.target.value) || 1)
                        }
                        className="w-12 rounded border border-slate-300 bg-white py-0.5 text-center text-xs font-semibold"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${c.variant.productName}`}
                        onClick={() => updateQty(c.variant.id, c.qtyUnits + 1)}
                        className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQty(c.variant.id, 0)}
                        className="ml-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Payment Mode (incl. SPLIT) */}
            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Payment Mode
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {(['CASH', 'UPI', 'CARD', 'UDHAAR', 'SPLIT'] as const).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setPaymentMode(mode);
                        setError(null);
                      }}
                      className={`rounded-lg border py-2 text-xs font-semibold transition ${
                        paymentMode === mode
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ),
                )}
              </div>
            </div>

            {/* Quick Cash Tender & Change Due Calculator */}
            {paymentMode === 'CASH' && cart.length > 0 && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Cash Tendered</span>
                  {cashTenderEval && (
                    <span
                      className={
                        cashTenderEval.isSufficient
                          ? 'font-bold text-emerald-700'
                          : 'font-bold text-amber-700'
                      }
                    >
                      {cashTenderEval.isSufficient
                        ? `Change Due: ${formatInr(cashTenderEval.diffPaise)}`
                        : `Short by: ${formatInr(Math.abs(cashTenderEval.diffPaise))}`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCashTendered(
                        paiseToInrString(cartTotals.totalAmountPaise),
                      )
                    }
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Exact
                  </button>
                  {['50', '100', '200', '500'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashTendered(amt)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder="Cash ₹"
                    className="ml-auto w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs font-semibold"
                  />
                </div>
              </div>
            )}

            {/* SPLIT Payment Breakdown */}
            {paymentMode === 'SPLIT' && cart.length > 0 && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-3">
                <div className="mb-2 text-xs font-bold text-blue-900">
                  Split Payment (Cash + UPI / Card)
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      Cash Received (₹)
                    </label>
                    <input
                      type="text"
                      value={splitCashInr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSplitCashInr(val);
                        try {
                          const cashP = Math.min(
                            cartTotals.totalAmountPaise,
                            Math.max(0, inrToPaise(val || '0')),
                          );
                          setSplitUpiInr(
                            paiseToInrString(cartTotals.totalAmountPaise - cashP),
                          );
                        } catch {
                          // Wait for valid number typing.
                        }
                      }}
                      className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      UPI / Card (₹)
                    </label>
                    <input
                      type="text"
                      value={splitUpiInr}
                      onChange={(e) => setSplitUpiInr(e.target.value)}
                      className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Inline Udhaar Customer Selector / Creator + Live Balance */}
            {paymentMode === 'UDHAAR' && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">
                    Udhaar Customer Account
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomerForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {showNewCustomerForm ? 'Cancel New' : '+ New Customer'}
                  </button>
                </div>

                {!showNewCustomerForm ? (
                  <>
                    <select
                      value={selectedCustomerPhone}
                      onChange={(e) => setSelectedCustomerPhone(e.target.value)}
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">-- Select Customer for Udhaar --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.phone}>
                          {c.customerName} ({c.phone}) — Bal: ₹
                          {c.udhaarBalanceInr}
                        </option>
                      ))}
                    </select>
                    {selectedCustomer && udhaarSummary && (
                      <div className="mt-2.5 rounded-lg border border-amber-200 bg-white px-3 py-2 text-[11px] text-slate-700">
                        <div className="flex justify-between">
                          <span>Outstanding Udhaar:</span>
                          <strong className="text-amber-900">
                            {formatInr(udhaarSummary.balancePaise)}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Credit Limit:</span>
                          <strong>
                            {formatInr(udhaarSummary.limitPaise)}
                          </strong>
                        </div>
                        <div className="flex justify-between border-t border-slate-100 pt-1 mt-1">
                          <span>Available Credit:</span>
                          <strong
                            className={
                              udhaarSummary.exceedsCredit
                                ? 'text-red-600'
                                : 'text-emerald-700'
                            }
                          >
                            {formatInr(udhaarSummary.availablePaise)}
                          </strong>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder="Customer Full Name"
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="10-digit mobile"
                        className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={creatingCustomer}
                        onClick={handleCreateInlineCustomer}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        {creatingCustomer ? 'Adding...' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Totals Breakdown */}
            <div className="mt-5 space-y-1.5 border-t border-slate-200 pt-4 text-sm">
              {taxProfile === 'REGULAR_GST' ? (
                <>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Taxable Subtotal</span>
                    <span>{formatInr(cartTotals.subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>CGST + SGST</span>
                    <span>{formatInr(cartTotals.gstAmountPaise)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>GST Tax Lines</span>
                  <span>
                    Zero GST ({RECEIPT_TITLE[cartTotals.invoiceType]})
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total Payable</span>
                <span>{formatInr(cartTotals.totalAmountPaise)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCompleteSale}
              className="mt-4 w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Generating Bill...' : 'Complete Sale & Print Bill'}
            </button>
          </div>
        </div>

        {/* Recent Invoices */}
        <section className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-base font-semibold text-slate-900">
            Recent POS Bills
          </h3>
          {invoices.length === 0 ? (
            <p className="text-sm text-slate-500">No sales billed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Bill #</th>
                    <th className="py-2 pr-4 font-semibold">Legal Type</th>
                    <th className="py-2 pr-4 font-semibold">Payment</th>
                    <th className="py-2 pr-4 font-semibold">Time (IST)</th>
                    <th className="py-2 pr-4 text-right font-semibold">Total</th>
                    <th className="py-2 text-right font-semibold">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2 pr-4 font-mono font-semibold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2 pr-4">{inv.invoiceType}</td>
                      <td className="py-2 pr-4">{inv.paymentMode}</td>
                      <td className="py-2 pr-4 text-slate-500">
                        {formatIstDateTime(inv.createdAt)}
                      </td>
                      <td className="py-2 pr-4 text-right font-bold">
                        ₹{inv.totalAmountInr}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(inv)}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Printable & WhatsApp-Shareable Receipt Modal */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {activeReceipt.invoiceType} GENERATED
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={buildWhatsAppShareUrl(activeReceipt)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Share on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setActiveReceipt(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              data-testid="pos-receipt"
              className="space-y-4 font-mono text-xs text-slate-800"
            >
              <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                <div className="text-sm font-bold uppercase text-slate-900">
                  {RECEIPT_TITLE[activeReceipt.invoiceType]}
                </div>
                <div className="mt-1 text-base font-bold text-slate-900">
                  {activeReceipt.shop.shopName}
                </div>
                <div className="text-[11px] text-slate-600">
                  {activeReceipt.shop.addressLine}, {activeReceipt.shop.city} -{' '}
                  {activeReceipt.shop.pincode}
                </div>
                <div className="text-[11px] text-slate-600">
                  Ph: {activeReceipt.shop.phone}
                  {activeReceipt.shop.gstin
                    ? ` | GSTIN: ${activeReceipt.shop.gstin}`
                    : ''}
                </div>
              </div>

              <div className="flex justify-between text-[11px]">
                <span>Bill #: {activeReceipt.invoiceNumber}</span>
                <span>{formatIstDateTime(activeReceipt.createdAt)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Mode: {activeReceipt.paymentMode}</span>
                {activeReceipt.customer && (
                  <span>
                    Customer: {activeReceipt.customer.customerName} (
                    {activeReceipt.customer.phone})
                  </span>
                )}
              </div>

              <table className="w-full border-y border-dashed border-slate-300 py-2 text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-1.5">Item</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Rate</th>
                    {activeReceipt.invoiceType === 'GST_TAX_INVOICE' && (
                      <th className="py-1.5 text-right">GST</th>
                    )}
                    <th className="py-1.5 text-right">Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {activeReceipt.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-1.5 pr-2">
                        <div>
                          {item.productName} ({item.packLabel})
                        </div>
                        {activeReceipt.invoiceType === 'GST_TAX_INVOICE' && (
                          <div className="text-[10px] text-slate-500">
                            HSN {item.hsnCode} • CGST ₹{item.cgstInr} + SGST ₹
                            {item.sgstInr}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 text-right">{item.qtyUnits}</td>
                      <td className="py-1.5 text-right">₹{item.unitPriceInr}</td>
                      {activeReceipt.invoiceType === 'GST_TAX_INVOICE' && (
                        <td className="py-1.5 text-right">
                          {item.gstRatePercent}%
                        </td>
                      )}
                      <td className="py-1.5 text-right font-semibold">
                        ₹{item.lineTotalInr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {activeReceipt.invoiceType === 'GST_TAX_INVOICE' ? (
                <div className="space-y-1 text-right text-[11px]">
                  <div>Taxable Value: ₹{activeReceipt.subtotalInr}</div>
                  <div>
                    CGST: ₹{activeReceipt.cgstTotalInr} | SGST: ₹
                    {activeReceipt.sgstTotalInr}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    GRAND TOTAL: ₹{activeReceipt.totalAmountInr}
                  </div>
                </div>
              ) : (
                <div className="space-y-1 text-right text-[11px]">
                  <div className="text-slate-500">
                    {activeReceipt.invoiceType === 'CASH_MEMO'
                      ? 'MRP Inclusive • No GST Charged (Unregistered Retailer)'
                      : 'Composition Taxable Person • Not eligible to collect GST'}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    TOTAL PAYABLE: ₹{activeReceipt.totalAmountInr}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </ShopShell>
  );
}
