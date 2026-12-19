'use client';

import { useId, useState } from 'react';

export interface ProductIconDescriptor {
  variantId?: string | null;
  eanBarcode?: string | null;
  brand?: string | null;
  productName?: string | null;
  packLabel?: string | null;
  categoryName?: string | null;
  requiresColdChain?: boolean;
}

export type PackIconKey =
  | 'oreo-10'
  | 'oreo-30'
  | 'parleg-10'
  | 'goodday-10'
  | 'marie-10'
  | 'amul-milk'
  | 'amul-dahi'
  | 'amul-paneer'
  | 'balaji-wafers'
  | 'lays-20'
  | 'maggi-14'
  | 'amul-kool'
  | 'thumsup-40'
  | 'tatasalt-28'
  | 'fallback-dairy'
  | 'fallback-biscuits'
  | 'fallback-snacks'
  | 'fallback-beverages'
  | 'fallback-staples'
  | 'fallback-grocery';

const REAL_PACKSHOT_SRC: Partial<Record<PackIconKey, string>> = {
  'oreo-10': '/products/oreo-10.jpg',
  'oreo-30': '/products/oreo-30.jpg',
  'parleg-10': '/products/parleg-10.jpg',
  'amul-milk': '/products/amul-taaza-500.jpg',
  'amul-dahi': '/products/amul-dahi-400.jpg',
  'amul-paneer': '/products/amul-paneer-200.jpg',
  'balaji-wafers': '/products/balaji-wafers-10.jpg',
  'amul-kool': '/products/amul-kool-180.jpg',
};

export function resolvePackIconKey(item: ProductIconDescriptor): PackIconKey {
  const ean = (item.eanBarcode ?? '').trim();
  const id = (item.variantId ?? '').toLowerCase();
  const text = `${item.brand ?? ''} ${item.productName ?? ''} ${item.packLabel ?? ''}`.toLowerCase();
  const cat = (item.categoryName ?? '').toLowerCase();

  if (ean === '7622201431105' || id === 'var-oreo-10') return 'oreo-10';
  if (ean === '7622201431303' || id === 'var-oreo-30') return 'oreo-30';
  if (ean === '8901719125102' || id === 'var-parleg-10') return 'parleg-10';
  if (ean === '8901262010016' || id === 'var-amul-taaza-500') return 'amul-milk';
  if (ean === '8901262040013' || id === 'var-amul-dahi-400') return 'amul-dahi';
  if (ean === '8901262070010' || id === 'var-amul-paneer-200') return 'amul-paneer';
  if (ean === '8906010500108' || id === 'var-balaji-wafers-10') return 'balaji-wafers';
  if (ean === '8901262150187' || id === 'var-amul-kool-180') return 'amul-kool';

  if (text.includes('oreo')) {
    return text.includes('30') || text.includes('120g') || text.includes('family')
      ? 'oreo-30'
      : 'oreo-10';
  }
  if (text.includes('parle')) return 'parleg-10';
  if (text.includes('good day')) return 'goodday-10';
  if (text.includes('marie')) return 'marie-10';
  if (text.includes('taaza') || (text.includes('amul') && text.includes('milk'))) return 'amul-milk';
  if (text.includes('dahi') || text.includes('curd')) return 'amul-dahi';
  if (text.includes('paneer')) return 'amul-paneer';
  if (text.includes('balaji') || text.includes('wafers')) return 'balaji-wafers';
  if (text.includes("lay's") || text.includes('lays')) return 'lays-20';
  if (text.includes('maggi') || text.includes('noodles')) return 'maggi-14';
  if (text.includes('kool')) return 'amul-kool';
  if (text.includes('thums up') || text.includes('cola')) return 'thumsup-40';
  if (text.includes('salt')) return 'tatasalt-28';

  if (
    item.requiresColdChain ||
    cat.includes('dairy') ||
    cat.includes('milk') ||
    cat.includes('cold')
  ) {
    return 'fallback-dairy';
  }
  if (cat.includes('biscuit') || cat.includes('bakery') || cat.includes('cookie')) {
    return 'fallback-biscuits';
  }
  if (cat.includes('snack') || cat.includes('namkeen') || cat.includes('chips')) {
    return 'fallback-snacks';
  }
  if (cat.includes('beverage') || cat.includes('drink') || cat.includes('juice')) {
    return 'fallback-beverages';
  }
  if (cat.includes('staple') || cat.includes('grain') || cat.includes('pulse')) {
    return 'fallback-staples';
  }
  return 'fallback-grocery';
}

export function getProductSurfaceBg(item: ProductIconDescriptor): string {
  const key = resolvePackIconKey(item);
  switch (key) {
    case 'oreo-10':
      return 'bg-white border-blue-200/80 shadow-xs';
    case 'oreo-30':
      return 'bg-white border-indigo-200/80 shadow-xs';
    case 'parleg-10':
    case 'goodday-10':
    case 'fallback-biscuits':
      return 'bg-white border-amber-200/80 shadow-xs';
    case 'marie-10':
    case 'balaji-wafers':
      return 'bg-white border-rose-200/80 shadow-xs';
    case 'amul-milk':
    case 'tatasalt-28':
    case 'fallback-dairy':
      return 'bg-white border-sky-200/80 shadow-xs';
    case 'amul-dahi':
      return 'bg-white border-emerald-200/80 shadow-xs';
    case 'amul-paneer':
    case 'maggi-14':
    case 'amul-kool':
    case 'fallback-snacks':
      return 'bg-white border-orange-200/80 shadow-xs';
    case 'lays-20':
      return 'bg-white border-blue-200/80 shadow-xs';
    case 'thumsup-40':
    case 'fallback-beverages':
      return 'bg-white border-cyan-200/80 shadow-xs';
    default:
      return 'bg-white border-slate-200/80 shadow-xs';
  }
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-8 h-8',
  sm: 'w-11 h-11',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

export function ProductPackIcon({
  item,
  size = 'md',
  className = '',
}: {
  item: ProductIconDescriptor;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const key = resolvePackIconKey(item);
  const photoSrc = REAL_PACKSHOT_SRC[key];
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  if (photoSrc && !imgFailed) {
    const label = `${item.productName ?? 'Product'} ${item.packLabel ?? ''}`.trim();
    return (
      <div
        className={`${sizeClass} shrink-0 inline-flex items-center justify-center overflow-hidden rounded-xl bg-white ${className}`}
      >
        <img
          src={photoSrc}
          alt={label}
          data-product-packshot={key}
          onError={() => setImgFailed(true)}
          className="h-full w-full scale-105 object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 inline-flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {renderSvg(key, uid, item)}
    </div>
  );
}

function renderSvg(
  key: PackIconKey,
  uid: string,
  item: ProductIconDescriptor,
) {
  const gradMain = `grad-main-${uid}`;
  const gradAccent = `grad-acc-${uid}`;
  const clipBody = `clip-body-${uid}`;

  switch (key) {
    case 'oreo-10':
      return (
        <svg viewBox="0 0 88 88" className="w-full h-full drop-shadow-sm">
          <defs>
            <linearGradient id={gradMain} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <clipPath id={clipBody}>
              <rect x="8" y="22" width="72" height="44" rx="7" />
            </clipPath>
          </defs>
          <path d="M8 28 L4 24 L4 64 L8 60 Z" fill="#1E40AF" />
          <path d="M80 28 L84 24 L84 64 L80 60 Z" fill="#1E40AF" />
          <g clipPath={`url(#${clipBody})`}>
            <rect x="8" y="22" width="72" height="44" fill={`url(#${gradMain})`} />
            <rect x="8" y="22" width="72" height="14" fill="#3B82F6" opacity="0.45" />
          </g>
          <circle cx="58" cy="46" r="13" fill="#1E293B" stroke="#0F172A" strokeWidth="2" />
          <path d="M46 47 Q58 53 70 47" stroke="#F8FAFC" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <rect x="14" y="34" width="28" height="13" rx="3" fill="#FFFFFF" />
          <text x="28" y="43.5" textAnchor="middle" fontFamily="Plus Jakarta Sans,sans-serif" fontWeight="800" fontSize="8.5" fill="#1D4ED8">
            OREO
          </text>
        </svg>
      );

    case 'oreo-30':
      return (
        <svg viewBox="0 0 88 88" className="w-full h-full drop-shadow-sm">
          <defs>
            <linearGradient id={gradMain} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          <rect x="20" y="8" width="48" height="72" rx="8" fill={`url(#${gradMain})`} />
          <rect x="27" y="18" width="34" height="14" rx="4" fill="#FFFFFF" />
          <text x="44" y="28" textAnchor="middle" fontFamily="Plus Jakarta Sans,sans-serif" fontWeight="800" fontSize="9.5" fill="#1E3A8A">
            OREO
          </text>
          <circle cx="44" cy="52" r="14" fill="#0F172A" stroke="#334155" strokeWidth="2" />
          <path d="M31 52 Q44 58 57 52" stroke="#FFFFFF" strokeWidth="3" fill="none" />
        </svg>
      );

    default: {
      const palette =
        key === 'fallback-dairy' || key === 'amul-milk' || key === 'amul-dahi' || key === 'amul-paneer'
          ? { top: '#0284C7', bottom: '#0369A1', pill: '#E0F2FE', tag: 'CHILLED' }
          : key === 'fallback-biscuits' || key === 'parleg-10' || key === 'goodday-10' || key === 'marie-10'
            ? { top: '#F59E0B', bottom: '#D97706', pill: '#FEF3C7', tag: 'BISCUIT' }
            : key === 'fallback-snacks' || key === 'balaji-wafers' || key === 'lays-20' || key === 'maggi-14'
              ? { top: '#EA580C', bottom: '#C2410C', pill: '#FFEDD5', tag: 'SNACK' }
              : key === 'fallback-beverages' || key === 'amul-kool' || key === 'thumsup-40'
                ? { top: '#0D9488', bottom: '#0F766E', pill: '#CCFBF1', tag: 'DRINK' }
                : key === 'fallback-staples' || key === 'tatasalt-28'
                  ? { top: '#047857', bottom: '#064E3B', pill: '#D1FAE5', tag: 'STAPLE' }
                  : { top: '#334155', bottom: '#1E293B', pill: '#E2E8F0', tag: 'PACK' };

      const shortBrand = (item.brand || item.productName || 'KIRANA')
        .trim()
        .slice(0, 7)
        .toUpperCase();

      return (
        <svg viewBox="0 0 88 88" className="w-full h-full drop-shadow-sm">
          <defs>
            <linearGradient id={gradAccent} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.top} />
              <stop offset="100%" stopColor={palette.bottom} />
            </linearGradient>
          </defs>
          <rect
            x="16"
            y="14"
            width="56"
            height="60"
            rx="10"
            fill="#FFFFFF"
            stroke={palette.top}
            strokeWidth="2.2"
          />
          <rect x="16" y="14" width="56" height="24" rx="8" fill={`url(#${gradAccent})`} />
          <text
            x="44"
            y="29.5"
            textAnchor="middle"
            fontFamily="Plus Jakarta Sans,sans-serif"
            fontWeight="800"
            fontSize="8"
            fill="#FFFFFF"
          >
            {shortBrand}
          </text>
          <rect x="24" y="45" width="40" height="15" rx="4" fill={palette.pill} />
          <text
            x="44"
            y="55"
            textAnchor="middle"
            fontFamily="Inter,sans-serif"
            fontWeight="800"
            fontSize="6.5"
            fill={palette.bottom}
          >
            {palette.tag}
          </text>
        </svg>
      );
    }
  }
}
