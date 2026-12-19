import { z } from 'zod';

export const taxProfileSchema = z.enum([
  'UNREGISTERED',
  'COMPOSITION',
  'REGULAR_GST',
]);

export const shopKycDocTypeSchema = z.enum([
  'GUMASTA_SHOP_ACT',
  'FSSAI_BASIC',
  'UDYAM_MSME',
  'UTILITY_BILL',
  'RENT_AGREEMENT',
  'GST_CERTIFICATE',
]);

export const storageZoneTypeSchema = z.enum([
  'AMBIENT_RACK',
  'COLD_COOLER',
  'FREEZER',
  'GODOWN_FLOOR',
]);

export const paymentModeSchema = z.enum([
  'CASH',
  'UPI',
  'CARD',
  'UDHAAR',
  'SPLIT',
]);

export const gstinRegex =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Phone or email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerShopSchema = z
  .object({
    shopName: z.string().trim().min(2, 'Shop name is required'),
    ownerName: z.string().trim().min(2, 'Owner name is required'),
    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    email: z.string().trim().email().optional().or(z.literal('')),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    addressLine: z.string().trim().min(5, 'Shop address is required'),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode'),
    city: z.string().trim().min(2, 'City is required'),
    state: z.string().trim().min(2).default('Gujarat'),
    taxProfile: taxProfileSchema.default('UNREGISTERED'),
    gstin: z.string().trim().toUpperCase().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.taxProfile === 'REGULAR_GST') {
      if (!data.gstin || !gstinRegex.test(data.gstin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gstin'],
          message: 'Valid 15-character GSTIN is required for Regular GST shops',
        });
      }
    } else if (data.gstin && !gstinRegex.test(data.gstin)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['gstin'],
        message: 'GSTIN format is invalid (15 characters expected)',
      });
    }
  });

export const shopOnboardingSchema = z
  .object({
    shopName: z.string().trim().min(2).optional(),
    ownerName: z.string().trim().min(2).optional(),
    addressLine: z.string().trim().min(5).optional(),
    pincode: z.string().trim().regex(/^\d{6}$/).optional(),
    city: z.string().trim().min(2).optional(),
    state: z.string().trim().min(2).optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    kycDocType: shopKycDocTypeSchema.nullable().optional(),
    kycDocUrl: z.string().trim().min(1).nullable().optional(),
    shopfrontPhotoUrl: z.string().trim().min(1).nullable().optional(),
    taxProfile: taxProfileSchema,
    gstin: z.string().trim().toUpperCase().nullable().optional(),
    budgetCapInr: z.number().positive().max(10000000).optional(),
    warehouseMode: z.boolean().optional(),
    dataOptIn: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.taxProfile === 'REGULAR_GST') {
      if (!data.gstin || !gstinRegex.test(data.gstin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gstin'],
          message: 'Valid 15-character GSTIN is required for Regular GST profile',
        });
      }
    } else if (data.gstin && !gstinRegex.test(data.gstin)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['gstin'],
        message: 'GSTIN format is invalid',
      });
    }
  });

export const createStorageZoneSchema = z.object({
  name: z.string().trim().min(2, 'Zone name is required'),
  zoneType: storageZoneTypeSchema,
  maxVolumeCc: z.number().int().positive(),
  maxWeightGrams: z.number().int().positive(),
  tempMinC: z.number().int().nullable().optional(),
  tempMaxC: z.number().int().nullable().optional(),
});

export const manualGrnSchema = z.object({
  storageZoneId: z.string().trim().optional().nullable(),
  variantId: z.string().trim().min(1, 'Product variant is required'),
  qtyUnits: z.coerce
    .number({ invalid_type_error: 'Quantity must be a whole number' })
    .int('Quantity must be a whole number')
    .positive('Quantity must be greater than 0')
    .max(1000000, 'Quantity cannot exceed 1,000,000 units'),
  batchNumber: z.string().trim().max(64).optional().nullable(),
  expiryDate: z
    .string()
    .trim()
    .refine(
      (val) =>
        val === '' ||
        (/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(val) &&
          !Number.isNaN(new Date(val).getTime())),
      'Enter a valid expiry date (YYYY-MM-DD or ISO string)',
    )
    .nullable()
    .optional(),
  unitCostInr: z
    .union([z.string(), z.number()])
    .transform((val) => String(val).trim())
    .refine(
      (val) => val === '' || /^\d+(\.\d{1,2})?$/.test(val),
      'Enter a valid unit cost in INR (e.g. 8.50)',
    )
    .optional()
    .nullable(),
  notes: z.string().trim().max(300).optional(),
  confirmOverride: z.boolean().optional(),
});

export const updateSkuMaxStockSchema = z.object({
  maxStockUnits: z
    .number()
    .int()
    .positive('Max stock must be at least 1 unit')
    .max(1000000)
    .nullable(),
});

export const posBillItemSchema = z.object({
  variantId: z.string().min(1),
  qtyUnits: z.number().int().positive(),
  unitPriceInr: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/)
    .optional(),
});

export const posBillSchema = z.object({
  paymentMode: paymentModeSchema.default('CASH'),
  splitCashInr: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/)
    .optional(),
  splitUpiInr: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/)
    .optional(),
  customerName: z.string().trim().optional(),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/)
    .optional()
    .or(z.literal('')),
  items: z.array(posBillItemSchema).min(1, 'Cart cannot be empty'),
});

export const weeklyStockCountItemSchema = z.object({
  storageZoneId: z.string().min(1),
  variantId: z.string().min(1),
  closingQtyUnits: z.number().int().min(0),
});

export const weeklyStockCountSchema = z.object({
  notes: z.string().trim().max(300).optional(),
  counts: z
    .array(weeklyStockCountItemSchema)
    .min(1, 'At least one stock count line is required'),
});

export const createCustomerSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required'),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  creditLimit: z.number().positive().max(1000000).optional(),
});

export type LoginDto = z.infer<typeof loginSchema>;
export type RegisterShopDto = z.infer<typeof registerShopSchema>;
export type ShopOnboardingDto = z.infer<typeof shopOnboardingSchema>;
export type CreateStorageZoneDto = z.infer<typeof createStorageZoneSchema>;
export type ManualGrnDto = z.infer<typeof manualGrnSchema>;
export type PosBillDto = z.infer<typeof posBillSchema>;
export type WeeklyStockCountDto = z.infer<typeof weeklyStockCountSchema>;
export type CreateCustomerDto = z.infer<typeof createCustomerSchema>;
export type UpdateSkuMaxStockDto = z.infer<typeof updateSkuMaxStockSchema>;
