'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  QrCode,
  ReceiptIndianRupee,
  Search,
  Split,
  Trash2,
  UserPlus,
  Users,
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
import { ShopShell, useShopProfile } from '@/components/ShopShell';
import {
  getProductSurfaceBg,
  ProductPackIcon,
} from '@/components/product-icons/ProductPackIcon';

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

function getCategoryEmoji(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('milk') || n.includes('dairy') || n.includes('curd') || n.includes('paneer')) {
    return '🥛';
  }
  if (n.includes('biscuit') || n.includes('cookie')) return '🍪';
  if (n.includes('snack') || n.includes('wafers') || n.includes('chips')) return '🍿';
  if (n.includes('beverage') || n.includes('drink')) return '🥤';
  return '🛒';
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

function PosBillingContent() {
  const { profile, dataVersion, refreshProfile, openAddStock, notify } =
    useShopProfile();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [variants, setVariants] = useState<CatalogVariantDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [invoices, setInvoices] = useState<ReceiptInvoiceDto[]>([]);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<
    'CASH' | 'UPI' | 'CARD' | 'UDHAAR' | 'SPLIT'
  >('CASH');

  const [cashTendered, setCashTendered] = useState<string>('');
  const [splitCashInr, setSplitCashInr] = useState<string>('');
  const [splitUpiInr, setSplitUpiInr] = useState<string>('');

  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState('');
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState<string | null>(null);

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
  }, [dataVersion]);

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
    setError(null);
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

  const splitMismatch = useMemo(() => {
    if (paymentMode !== 'SPLIT' || cartTotals.totalAmountPaise <= 0) return false;
    try {
      const cPaise = inrToPaise(splitCashInr || '0');
      const uPaise = inrToPaise(splitUpiInr || '0');
      return cPaise < 0 || uPaise < 0 || cPaise + uPaise !== cartTotals.totalAmountPaise;
    } catch {
      return true;
    }
  }, [paymentMode, splitCashInr, splitUpiInr, cartTotals.totalAmountPaise]);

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
    setCustomerError(null);
    setError(null);
    if (newCustomerName.trim().length < 2) {
      setCustomerError('Enter customer name (at least 2 characters).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(newCustomerPhone.trim())) {
      setCustomerError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setCreatingCustomer(true);
    try {
      const res = await apiRequest<{ customer: CustomerDto }>('/shop/customers', {
        method: 'POST',
        body: JSON.stringify({
          customerName: newCustomerName.trim(),
          phone: newCustomerPhone.trim(),
        }),
      });
      await loadPosData();
      setSelectedCustomerPhone(res.customer.phone);
      setShowNewCustomerForm(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
      notify('success', `Customer ${res.customer.customerName} added.`);
    } catch (err) {
      setCustomerError(
        err instanceof Error ? err.message : 'Failed to add customer',
      );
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

    if (paymentMode === 'SPLIT' && splitMismatch) {
      setError(
        `Split Cash + UPI amounts must equal ${formatInr(cartTotals.totalAmountPaise)}.`,
      );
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
      notify(
        'success',
        `Bill #${res.invoice.invoiceNumber} completed (₹${res.invoice.totalAmountInr}).`,
      );
      await Promise.all([loadPosData(), refreshProfile()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Billing failed');
    } finally {
      setSubmitting(false);
    }
  }

  const totalCartUnits = cart.reduce((sum, item) => sum + item.qtyUnits, 0);

  return (
    <>
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Fast Counter Register
            </h2>
            <p className="text-sm text-slate-500">
              Receipt Mode:{' '}
              <strong className="text-emerald-700">
                {RECEIPT_TITLE[cartTotals.invoiceType]}
              </strong>{' '}
              ({taxProfile}) • Earliest-expiry stock billed first
            </p>
          </div>
          {totalCartUnits > 0 && (
            <div className="rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
              {totalCartUnits} item(s) • {formatInr(cartTotals.totalAmountPaise)}
            </div>
          )}
        </div>

        {/* Clean 65/35 Split */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left (~65%): Search, Category Chips & Tactile Product Cards */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleBarcodeOrSearchEnter}
                placeholder="Search item or scan EAN barcode + press Enter..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-medium shadow-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                }`}
              >
                <span>✨</span>
                All
              </button>
              {categoryNames.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <span>{getCategoryEmoji(cat)}</span>
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {filteredVariants.map((v) => {
                const inCartQty = cartQtyMap.get(v.id) ?? 0;
                const outOfStock = v.totalStockUnits <= 0;
                return (
                  <div
                    key={v.id}
                    className={`product-card glass-card relative flex w-full min-w-0 items-center gap-3.5 rounded-2xl p-3.5 transition ${
                      inCartQty > 0
                        ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/25'
                        : 'hover:border-emerald-400'
                    }`}
                  >
                    {inCartQty > 0 && (
                      <span className="absolute -right-1.5 -top-1.5 rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-white shadow-md">
                        ×{inCartQty}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(v)}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-left disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      <div
                        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border p-1 ${getProductSurfaceBg(
                          {
                            variantId: v.id,
                            eanBarcode: v.eanBarcode,
                            brand: v.brand,
                            productName: v.productName,
                            packLabel: v.packLabel,
                            categoryName: v.category.name,
                            requiresColdChain: v.requiresColdChain,
                          },
                        )}`}
                      >
                        <ProductPackIcon
                          item={{
                            variantId: v.id,
                            eanBarcode: v.eanBarcode,
                            brand: v.brand,
                            productName: v.productName,
                            packLabel: v.packLabel,
                            categoryName: v.category.name,
                            requiresColdChain: v.requiresColdChain,
                          }}
                          size="md"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                            {v.brand}
                          </span>
                          <span className="tabular shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-extrabold text-slate-900">
                            ₹{shortRupees(v.mrpInr)}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-display text-sm font-extrabold text-slate-900">
                          {v.productName}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {v.packLabel}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span
                            className={`font-bold ${
                              outOfStock
                                ? 'text-rose-600'
                                : v.totalStockUnits <= 5
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {outOfStock ? 'Out of stock' : `${v.totalStockUnits} in stock`}
                          </span>
                          {!outOfStock && (
                            <span className="font-bold text-emerald-700">
                              Tap +1
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {outOfStock && (
                      <button
                        type="button"
                        onClick={() => openAddStock(v.id)}
                        className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        + Restock
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right (~35%): High-Contrast Bill Register */}
          <div id="pos-register" className="min-w-0 lg:col-span-4">
            <div className="sticky top-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
              <div className="bg-emeraldDeep px-5 py-4 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ReceiptIndianRupee className="h-5 w-5 text-amber-400" />
                    <h3 className="font-display text-base font-extrabold">
                      Bill Register
                    </h3>
                  </div>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-100">
                    {RECEIPT_TITLE[cartTotals.invoiceType]}
                  </span>
                </div>
                {cart.length > 0 && (
                  <div className="mt-2 flex items-baseline justify-between border-t border-white/15 pt-2 text-xs text-emerald-100">
                    <span>{totalCartUnits} item(s)</span>
                    <span className="tabular font-display text-xl font-extrabold text-amber-300">
                      {formatInr(cartTotals.totalAmountPaise)}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5">
                {cart.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-medium text-slate-500">
                    Tap product cards or scan an EAN barcode to add items.
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div
                        key={item.variant.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ProductPackIcon item={item.variant} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900">
                              {item.variant.productName} ({item.variant.packLabel})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              ₹{item.variant.mrpInr} × {item.qtyUnits}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.variant.productName}`}
                            onClick={() =>
                              updateQty(item.variant.id, item.qtyUnits - 1)
                            }
                            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="tabular w-5 text-center font-mono text-xs font-extrabold">
                            {item.qtyUnits}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.variant.productName}`}
                            onClick={() =>
                              updateQty(item.variant.id, item.qtyUnits + 1)
                            }
                            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.variant.productName}`}
                            onClick={() => updateQty(item.variant.id, 0)}
                            className="ml-0.5 rounded-lg p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Segmented Payment Mode */}
                <div className="mt-4 space-y-2">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Payment Mode
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'CASH', label: 'CASH', icon: Banknote },
                        { id: 'UPI', label: 'UPI', icon: QrCode },
                        { id: 'CARD', label: 'CARD', icon: CreditCard },
                        { id: 'UDHAAR', label: 'UDHAAR', icon: Users },
                        { id: 'SPLIT', label: 'SPLIT', icon: Split },
                      ] as const
                    ).map((mode) => {
                      const ModeIcon = mode.icon;
                      const active = paymentMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            setPaymentMode(mode.id);
                            setError(null);
                          }}
                          className={`flex flex-col items-center gap-0.5 rounded-xl border py-2 text-[10px] font-extrabold transition ${
                            active
                              ? 'border-emeraldDeep bg-emeraldDeep text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <ModeIcon className="h-3.5 w-3.5" />
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* CASH Quick Tender */}
                {paymentMode === 'CASH' && cart.length > 0 && (
                  <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCashTendered(paiseToInrString(cartTotals.totalAmountPaise))
                        }
                        className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                      >
                        Exact ({formatInr(cartTotals.totalAmountPaise)})
                      </button>
                      {['50', '100', '200', '500'].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashTendered(amt)}
                          className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      placeholder="Cash given (₹)"
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-mono text-xs font-bold focus:border-emerald-600 focus:outline-none"
                    />
                    {cashTenderEval && (
                      <div
                        className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                          cashTenderEval.isSufficient
                            ? 'bg-emerald-100 text-emerald-950'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        <span>
                          {cashTenderEval.isSufficient
                            ? 'Change Due:'
                            : 'Balance Short:'}
                        </span>
                        <span className="tabular font-mono">
                          {formatInr(Math.abs(cashTenderEval.diffPaise))}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* UPI Counter QR Preview */}
                {paymentMode === 'UPI' && cart.length > 0 && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-white p-1">
                      <QrCode className="h-10 w-10 text-emeraldDeep" />
                    </div>
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-bold text-slate-900">
                        UPI Counter QR • {profile?.tenant.shopName ?? 'Kirana'}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Collect{' '}
                        <strong className="font-mono text-sky-900">
                          {formatInr(cartTotals.totalAmountPaise)}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* SPLIT Mode */}
                {paymentMode === 'SPLIT' && cart.length > 0 && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-bold text-slate-800">
                      Split Cash + UPI
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-medium text-slate-600">
                          Cash (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={splitCashInr}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSplitCashInr(val);
                            setError(null);
                            try {
                              const cPaise = Math.min(
                                cartTotals.totalAmountPaise,
                                Math.max(0, inrToPaise(val || '0')),
                              );
                              setSplitUpiInr(
                                paiseToInrString(
                                  cartTotals.totalAmountPaise - cPaise,
                                ),
                              );
                            } catch {
                              // allow partial decimal typing
                            }
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-slate-600">
                          UPI / Card (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={splitUpiInr}
                          onChange={(e) => {
                            setSplitUpiInr(e.target.value);
                            setError(null);
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                    </div>
                    {splitMismatch && (
                      <div className="text-[11px] font-semibold text-rose-600">
                        Split Cash + UPI must equal{' '}
                        {formatInr(cartTotals.totalAmountPaise)}.
                      </div>
                    )}
                  </div>
                )}

                {/* UDHAAR Inline Customer Selector / Creator */}
                {paymentMode === 'UDHAAR' && (
                  <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-amber-950">
                        Udhaar Account
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewCustomerForm((v) => !v);
                          setCustomerError(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 hover:underline"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {showNewCustomerForm ? 'Cancel' : '+ Add New'}
                      </button>
                    </div>

                    {!showNewCustomerForm ? (
                      <>
                        <select
                          aria-label="Select Udhaar Customer"
                          value={selectedCustomerPhone}
                          onChange={(e) =>
                            setSelectedCustomerPhone(e.target.value)
                          }
                          className="w-full min-w-0 max-w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold"
                        >
                          <option value="">Select customer...</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.phone}>
                              {c.customerName} ({c.phone}) — Due ₹
                              {c.udhaarBalanceInr}
                            </option>
                          ))}
                        </select>

                        {selectedCustomer && udhaarSummary && (
                          <div
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                              udhaarSummary.exceedsCredit
                                ? 'border-rose-300 bg-rose-50 text-rose-800'
                                : 'border-amber-200 bg-white text-slate-700'
                            }`}
                          >
                            <div className="flex justify-between font-bold">
                              <span>Due:</span>
                              <span className="tabular font-mono">
                                {formatInr(udhaarSummary.balancePaise)} / Limit{' '}
                                {formatInr(udhaarSummary.limitPaise)}
                              </span>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="space-y-2 rounded-xl border border-amber-200 bg-white p-2.5">
                        {customerError && (
                          <div className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">
                            {customerError}
                          </div>
                        )}
                        <input
                          type="text"
                          value={newCustomerName}
                          onChange={(e) => setNewCustomerName(e.target.value)}
                          placeholder="Customer Name"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={newCustomerPhone}
                          onChange={(e) => setNewCustomerPhone(e.target.value)}
                          placeholder="10-digit Mobile"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={creatingCustomer}
                          onClick={() => void handleCreateInlineCustomer()}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                        >
                          {creatingCustomer && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          {creatingCustomer ? 'Saving...' : 'Save Customer'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Taxable / Subtotal</span>
                    <span className="tabular font-mono font-semibold text-slate-800">
                      {formatInr(cartTotals.subtotalPaise)}
                    </span>
                  </div>
                  {taxProfile === 'REGULAR_GST' ? (
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>CGST + SGST</span>
                      <span className="tabular font-mono font-semibold">
                        {formatInr(cartTotals.gstAmountPaise)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>GST Tax Lines</span>
                      <span>Zero GST ({RECEIPT_TITLE[cartTotals.invoiceType]})</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-base font-extrabold text-slate-900">
                    <span>Total Payable</span>
                    <span className="tabular font-display text-lg text-emeraldDeep">
                      {formatInr(cartTotals.totalAmountPaise)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0 || submitting}
                  onClick={() => void handleCompleteSale()}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-display text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting
                    ? 'Generating Bill...'
                    : cart.length > 0
                      ? `Complete Bill (${formatInr(cartTotals.totalAmountPaise)})`
                      : 'Complete Sale & Print Bill'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Invoices */}
        <section className="glass-card min-w-0 rounded-2xl p-4 sm:p-5">
          <h3 className="mb-3 font-display text-base font-extrabold text-slate-900">
            Recent POS Bills
          </h3>
          {invoices.length === 0 ? (
            <p className="text-sm text-slate-500">No sales billed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-bold">Bill #</th>
                    <th className="py-2 pr-4 font-bold">Legal Type</th>
                    <th className="py-2 pr-4 font-bold">Payment</th>
                    <th className="py-2 pr-4 font-bold">Time (IST)</th>
                    <th className="py-2 pr-4 text-right font-bold">Total</th>
                    <th className="py-2 text-right font-bold">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-mono font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {inv.invoiceType}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-slate-700">
                        {inv.paymentMode}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500">
                        {formatIstDateTime(inv.createdAt)}
                      </td>
                      <td className="tabular py-2.5 pr-4 text-right font-mono font-extrabold text-slate-900">
                        ₹{inv.totalAmountInr}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(inv)}
                          className="font-bold text-emerald-700 hover:underline"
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

      {/* Sticky Mobile Checkout Summary Bar */}
      {cart.length > 0 && !activeReceipt && (
        <div className="no-print fixed inset-x-3 bottom-[68px] z-30 md:hidden">
          <a
            href="#pos-register"
            className="flex items-center justify-between rounded-2xl bg-emeraldDeep px-4 py-3 text-xs font-extrabold text-white shadow-xl"
          >
            <span>
              {totalCartUnits} item(s) • {formatInr(cartTotals.totalAmountPaise)}
            </span>
            <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-slate-950">
              Checkout ↓
            </span>
          </a>
        </div>
      )}

      {/* Printable & WhatsApp-Shareable Receipt Modal */}
      {activeReceipt && (
        <div className="print-receipt-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <div className="print-receipt-dialog max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-emeraldDeep px-5 py-3.5 text-white">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                {activeReceipt.invoiceType} GENERATED
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={buildWhatsAppShareUrl(activeReceipt)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Share on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setActiveReceipt(null)}
                  className="rounded-xl p-1 text-white/75 hover:bg-white/15 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              data-testid="pos-receipt"
              className="print-receipt-root space-y-4 p-6 font-mono text-xs text-slate-800"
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
                    Total Payable: ₹{activeReceipt.totalAmountInr}
                  </div>
                </div>
              ) : (
                <div className="space-y-1 text-right text-[11px]">
                  <div className="text-slate-500">
                    {activeReceipt.invoiceType === 'BILL_OF_SUPPLY'
                      ? 'Composition Scheme — Not eligible to collect GST'
                      : 'MRP Inclusive — Cash Memo (No GST lines)'}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    Total Payable: ₹{activeReceipt.totalAmountInr}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function PosBillingPage() {
  return (
    <ShopShell>
      <PosBillingContent />
    </ShopShell>
  );
}
