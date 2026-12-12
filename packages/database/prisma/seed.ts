import {
  AccountType,
  KycStatus,
  PrismaClient,
  ShopKycDocType,
  ShopKycTier,
  StockMovementType,
  StorageZoneType,
  SupplierType,
  TaxProfile,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addHours(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

async function main() {
  const now = new Date();
  const passwordHash = await bcrypt.hash('Password@123', 10);

  // 1. 4-Level Global Food & Dairy Category Tree
  const foodRoot = await prisma.category.upsert({
    where: { slug: 'food-beverages' },
    update: { name: 'Food & Beverages', isFoodCategory: true, isPerishable: false },
    create: {
      id: 'cat-food-beverages',
      name: 'Food & Beverages',
      slug: 'food-beverages',
      isFoodCategory: true,
      isPerishable: false,
    },
  });

  const biscuitsCat = await prisma.category.upsert({
    where: { slug: 'biscuits-cookies' },
    update: {
      parentId: foodRoot.id,
      name: 'Biscuits & Cookies',
      isFoodCategory: true,
      isPerishable: false,
    },
    create: {
      id: 'cat-biscuits-cookies',
      parentId: foodRoot.id,
      name: 'Biscuits & Cookies',
      slug: 'biscuits-cookies',
      isFoodCategory: true,
      isPerishable: false,
    },
  });

  const dairyCat = await prisma.category.upsert({
    where: { slug: 'dairy-fresh' },
    update: {
      parentId: foodRoot.id,
      name: 'Dairy & Fresh',
      isFoodCategory: true,
      isPerishable: true,
    },
    create: {
      id: 'cat-dairy-fresh',
      parentId: foodRoot.id,
      name: 'Dairy & Fresh',
      slug: 'dairy-fresh',
      isFoodCategory: true,
      isPerishable: true,
    },
  });

  const snacksCat = await prisma.category.upsert({
    where: { slug: 'snacks-namkeen' },
    update: {
      parentId: foodRoot.id,
      name: 'Snacks & Namkeen',
      isFoodCategory: true,
      isPerishable: false,
    },
    create: {
      id: 'cat-snacks-namkeen',
      parentId: foodRoot.id,
      name: 'Snacks & Namkeen',
      slug: 'snacks-namkeen',
      isFoodCategory: true,
      isPerishable: false,
    },
  });

  const beveragesCat = await prisma.category.upsert({
    where: { slug: 'beverages' },
    update: {
      parentId: foodRoot.id,
      name: 'Beverages',
      isFoodCategory: true,
      isPerishable: false,
    },
    create: {
      id: 'cat-beverages',
      parentId: foodRoot.id,
      name: 'Beverages',
      slug: 'beverages',
      isFoodCategory: true,
      isPerishable: false,
    },
  });

  // 2. Indian Food, Biscuit & Dairy SKUs (ProductVariant)
  const variantsData = [
    {
      id: 'var-oreo-10',
      categoryId: biscuitsCat.id,
      brand: 'Cadbury Oreo',
      productName: 'Oreo Original',
      packLabel: '₹10 Pack (43.75g)',
      eanBarcode: '7622201431105',
      mrpInr: '10.00',
      packWeightGrams: 44,
      unitVolumeCc: 80,
      unitsPerCase: 144,
      hsnCode: '19053100',
      gstRatePercent: '5.00',
      shelfLifeDays: 180,
      requiresColdChain: false,
    },
    {
      id: 'var-oreo-30',
      categoryId: biscuitsCat.id,
      brand: 'Cadbury Oreo',
      productName: 'Oreo Original',
      packLabel: '₹30 Pack (120g)',
      eanBarcode: '7622201431303',
      mrpInr: '30.00',
      packWeightGrams: 120,
      unitVolumeCc: 220,
      unitsPerCase: 48,
      hsnCode: '19053100',
      gstRatePercent: '5.00',
      shelfLifeDays: 180,
      requiresColdChain: false,
    },
    {
      id: 'var-parleg-10',
      categoryId: biscuitsCat.id,
      brand: 'Parle',
      productName: 'Parle-G Gold',
      packLabel: '₹10 Pack (100g)',
      eanBarcode: '8901719125102',
      mrpInr: '10.00',
      packWeightGrams: 100,
      unitVolumeCc: 150,
      unitsPerCase: 120,
      hsnCode: '19053100',
      gstRatePercent: '5.00',
      shelfLifeDays: 180,
      requiresColdChain: false,
    },
    {
      id: 'var-amul-taaza-500',
      categoryId: dairyCat.id,
      brand: 'Amul',
      productName: 'Amul Taaza Toned Milk',
      packLabel: '500ml Pouch',
      eanBarcode: '8901262010016',
      mrpInr: '27.00',
      packWeightGrams: 515,
      unitVolumeCc: 520,
      unitsPerCase: 24,
      hsnCode: '04012000',
      gstRatePercent: '0.00',
      shelfLifeDays: 2,
      requiresColdChain: true,
    },
    {
      id: 'var-amul-dahi-400',
      categoryId: dairyCat.id,
      brand: 'Amul',
      productName: 'Amul Masti Dahi',
      packLabel: '400g Cup',
      eanBarcode: '8901262040013',
      mrpInr: '35.00',
      packWeightGrams: 410,
      unitVolumeCc: 450,
      unitsPerCase: 20,
      hsnCode: '04039090',
      gstRatePercent: '0.00',
      shelfLifeDays: 10,
      requiresColdChain: true,
    },
    {
      id: 'var-amul-paneer-200',
      categoryId: dairyCat.id,
      brand: 'Amul',
      productName: 'Amul Fresh Paneer',
      packLabel: '200g Pack',
      eanBarcode: '8901262070010',
      mrpInr: '92.00',
      packWeightGrams: 205,
      unitVolumeCc: 230,
      unitsPerCase: 20,
      hsnCode: '04061000',
      gstRatePercent: '5.00',
      shelfLifeDays: 15,
      requiresColdChain: true,
    },
    {
      id: 'var-balaji-wafers-10',
      categoryId: snacksCat.id,
      brand: 'Balaji',
      productName: 'Simply Salted Wafers',
      packLabel: '₹10 Pack (35g)',
      eanBarcode: '8906010500108',
      mrpInr: '10.00',
      packWeightGrams: 38,
      unitVolumeCc: 280,
      unitsPerCase: 60,
      hsnCode: '20052000',
      gstRatePercent: '12.00',
      shelfLifeDays: 120,
      requiresColdChain: false,
    },
    {
      id: 'var-amul-kool-180',
      categoryId: beveragesCat.id,
      brand: 'Amul',
      productName: 'Amul Kool Elaichi',
      packLabel: '180ml Bottle',
      eanBarcode: '8901262150187',
      mrpInr: '25.00',
      packWeightGrams: 210,
      unitVolumeCc: 200,
      unitsPerCase: 30,
      hsnCode: '22029930',
      gstRatePercent: '12.00',
      shelfLifeDays: 180,
      requiresColdChain: false,
    },
  ];

  for (const v of variantsData) {
    await prisma.productVariant.upsert({
      where: { eanBarcode: v.eanBarcode },
      update: {
        categoryId: v.categoryId,
        brand: v.brand,
        productName: v.productName,
        packLabel: v.packLabel,
        mrpInr: v.mrpInr,
        packWeightGrams: v.packWeightGrams,
        unitVolumeCc: v.unitVolumeCc,
        unitsPerCase: v.unitsPerCase,
        hsnCode: v.hsnCode,
        gstRatePercent: v.gstRatePercent,
        shelfLifeDays: v.shelfLifeDays,
        requiresColdChain: v.requiresColdChain,
      },
      create: v,
    });
  }

  // 3. Test Tenants (Gandhinagar 382010 & Bopal Ahmedabad 380058)
  const krishnaShop = await prisma.tenant.upsert({
    where: { id: 'tenant-krishna-kirana' },
    update: {
      shopName: 'Shree Krishna Kirana',
      ownerName: 'Rameshbhai Patel',
      phone: '9876500001',
      addressLine: 'Plot 14, Sector 21 Shopping Centre',
      pincode: '382010',
      city: 'Gandhinagar',
      state: 'Gujarat',
      lat: '23.223700',
      lng: '72.650000',
      kycTier: ShopKycTier.SHOP_VERIFIED,
      kycDocType: ShopKycDocType.GUMASTA_SHOP_ACT,
      kycDocUrl: '/demo-docs/krishna-gumasta.pdf',
      shopfrontPhotoUrl: '/demo-docs/krishna-shopfront.jpg',
      taxProfile: TaxProfile.UNREGISTERED,
      gstin: null,
      budgetCapInr: '25000.00',
      warehouseMode: false,
      dataOptIn: true,
      dataOptInAt: now,
    },
    create: {
      id: 'tenant-krishna-kirana',
      shopName: 'Shree Krishna Kirana',
      ownerName: 'Rameshbhai Patel',
      phone: '9876500001',
      addressLine: 'Plot 14, Sector 21 Shopping Centre',
      pincode: '382010',
      city: 'Gandhinagar',
      state: 'Gujarat',
      lat: '23.223700',
      lng: '72.650000',
      kycTier: ShopKycTier.SHOP_VERIFIED,
      kycDocType: ShopKycDocType.GUMASTA_SHOP_ACT,
      kycDocUrl: '/demo-docs/krishna-gumasta.pdf',
      shopfrontPhotoUrl: '/demo-docs/krishna-shopfront.jpg',
      taxProfile: TaxProfile.UNREGISTERED,
      gstin: null,
      budgetCapInr: '25000.00',
      warehouseMode: false,
      dataOptIn: true,
      dataOptInAt: now,
    },
  });

  const patelSupermart = await prisma.tenant.upsert({
    where: { id: 'tenant-patel-supermart' },
    update: {
      shopName: 'Patel Supermart',
      ownerName: 'Kiranbhai Patel',
      phone: '9876500002',
      addressLine: 'Shop 2, Gala Empire, South Bopal',
      pincode: '380058',
      city: 'Ahmedabad',
      state: 'Gujarat',
      lat: '23.025800',
      lng: '72.468200',
      kycTier: ShopKycTier.GST_VERIFIED,
      kycDocType: ShopKycDocType.GST_CERTIFICATE,
      kycDocUrl: '/demo-docs/patel-gst.pdf',
      shopfrontPhotoUrl: '/demo-docs/patel-shopfront.jpg',
      taxProfile: TaxProfile.REGULAR_GST,
      gstin: '24AABCP1234F1Z5',
      budgetCapInr: '75000.00',
      warehouseMode: false,
      dataOptIn: true,
      dataOptInAt: now,
    },
    create: {
      id: 'tenant-patel-supermart',
      shopName: 'Patel Supermart',
      ownerName: 'Kiranbhai Patel',
      phone: '9876500002',
      addressLine: 'Shop 2, Gala Empire, South Bopal',
      pincode: '380058',
      city: 'Ahmedabad',
      state: 'Gujarat',
      lat: '23.025800',
      lng: '72.468200',
      kycTier: ShopKycTier.GST_VERIFIED,
      kycDocType: ShopKycDocType.GST_CERTIFICATE,
      kycDocUrl: '/demo-docs/patel-gst.pdf',
      shopfrontPhotoUrl: '/demo-docs/patel-shopfront.jpg',
      taxProfile: TaxProfile.REGULAR_GST,
      gstin: '24AABCP1234F1Z5',
      budgetCapInr: '75000.00',
      warehouseMode: false,
      dataOptIn: true,
      dataOptInAt: now,
    },
  });

  // 4. Default Kirana Storage Zones (Main Shop + Fridge / Cooler)
  const krishnaAmbient = await prisma.storageZone.upsert({
    where: { id: 'zone-krishna-ambient-1' },
    update: {
      name: 'Main Shop',
      zoneType: StorageZoneType.AMBIENT_RACK,
      maxVolumeCc: 2000000,
      maxWeightGrams: 500000,
    },
    create: {
      id: 'zone-krishna-ambient-1',
      tenantId: krishnaShop.id,
      name: 'Main Shop',
      zoneType: StorageZoneType.AMBIENT_RACK,
      maxVolumeCc: 2000000,
      maxWeightGrams: 500000,
    },
  });

  const krishnaCooler = await prisma.storageZone.upsert({
    where: { id: 'zone-krishna-cooler-1' },
    update: {
      name: 'Fridge / Cooler',
      zoneType: StorageZoneType.COLD_COOLER,
      maxVolumeCc: 320000,
      maxWeightGrams: 120000,
      tempMinC: 2,
      tempMaxC: 6,
    },
    create: {
      id: 'zone-krishna-cooler-1',
      tenantId: krishnaShop.id,
      name: 'Fridge / Cooler',
      zoneType: StorageZoneType.COLD_COOLER,
      maxVolumeCc: 320000,
      maxWeightGrams: 120000,
      tempMinC: 2,
      tempMaxC: 6,
    },
  });

  const patelRack1 = await prisma.storageZone.upsert({
    where: { id: 'zone-patel-ambient-1' },
    update: {
      name: 'Main Shop',
      zoneType: StorageZoneType.AMBIENT_RACK,
      maxVolumeCc: 3000000,
      maxWeightGrams: 800000,
    },
    create: {
      id: 'zone-patel-ambient-1',
      tenantId: patelSupermart.id,
      name: 'Main Shop',
      zoneType: StorageZoneType.AMBIENT_RACK,
      maxVolumeCc: 3000000,
      maxWeightGrams: 800000,
    },
  });

  const patelFreezer = await prisma.storageZone.upsert({
    where: { id: 'zone-patel-freezer-1' },
    update: {
      name: 'Fridge / Cooler',
      zoneType: StorageZoneType.COLD_COOLER,
      maxVolumeCc: 320000,
      maxWeightGrams: 120000,
      tempMinC: 2,
      tempMaxC: 6,
    },
    create: {
      id: 'zone-patel-freezer-1',
      tenantId: patelSupermart.id,
      name: 'Fridge / Cooler',
      zoneType: StorageZoneType.COLD_COOLER,
      maxVolumeCc: 320000,
      maxWeightGrams: 120000,
      tempMinC: 2,
      tempMaxC: 6,
    },
  });

  // Optional simple Max Stock (units) limits per SKU for Phase 3 Auto-Order
  const skuMaxSeeds = [
    { tenantId: krishnaShop.id, variantId: 'var-oreo-10', maxStockUnits: 120 },
    { tenantId: krishnaShop.id, variantId: 'var-parleg-10', maxStockUnits: 80 },
    { tenantId: krishnaShop.id, variantId: 'var-amul-taaza-500', maxStockUnits: 48 },
    { tenantId: krishnaShop.id, variantId: 'var-amul-dahi-400', maxStockUnits: 50 },
    { tenantId: krishnaShop.id, variantId: 'var-amul-paneer-200', maxStockUnits: 48 },
  ];
  for (const cfg of skuMaxSeeds) {
    await prisma.shopSkuConfig.upsert({
      where: {
        tenantId_variantId: {
          tenantId: cfg.tenantId,
          variantId: cfg.variantId,
        },
      },
      update: { maxStockUnits: cfg.maxStockUnits },
      create: cfg,
    });
  }

  // 5. Verified & Pending Suppliers
  const gujaratFoods = await prisma.supplier.upsert({
    where: { phone: '9876500003' },
    update: {
      businessName: 'Gujarat Foods Distributors',
      kycStatus: KycStatus.VERIFIED,
      fssaiNo: '10724026000412',
      fssaiExpiry: addDays(now, 365),
      servicePincodes: ['382010', '380058'],
    },
    create: {
      id: 'sup-gujarat-foods',
      supplierType: SupplierType.VERIFIED_DISTRIBUTOR,
      businessName: 'Gujarat Foods Distributors',
      ownerName: 'Maheshbhai Shah',
      phone: '9876500003',
      gstin: '24AAACG4321D1Z9',
      fssaiNo: '10724026000412',
      fssaiExpiry: addDays(now, 365),
      godownAddress: 'GIDC Sector 28, Plot 88, Gandhinagar',
      godownLat: '23.251200',
      godownLng: '72.662100',
      servicePincodes: ['382010', '380058'],
      kycStatus: KycStatus.VERIFIED,
      onTimeRate: '98.50',
      fillRate: '97.20',
    },
  });

  const pendingAgro = await prisma.supplier.upsert({
    where: { phone: '9876500099' },
    update: {
      businessName: 'Pending Agro Supply',
      kycStatus: KycStatus.PENDING,
      servicePincodes: ['382010'],
    },
    create: {
      id: 'sup-pending-agro',
      supplierType: SupplierType.VERIFIED_DISTRIBUTOR,
      businessName: 'Pending Agro Supply',
      ownerName: 'Sureshbhai Desai',
      phone: '9876500099',
      gstin: '24AAACP9999K1Z2',
      fssaiNo: '10724026000999',
      fssaiExpiry: addDays(now, 180),
      godownAddress: 'Adalaj Ring Road, Gandhinagar',
      servicePincodes: ['382010'],
      kycStatus: KycStatus.PENDING,
    },
  });

  // Wholesale Catalog for Verified & Pending Suppliers
  const wholesaleItems = [
    { variantId: 'var-oreo-10', wholesalePriceInr: '8.60', moqUnits: 24, availableQty: 1200, etaHours: 4 },
    { variantId: 'var-oreo-30', wholesalePriceInr: '25.80', moqUnits: 12, availableQty: 500, etaHours: 4 },
    { variantId: 'var-parleg-10', wholesalePriceInr: '8.75', moqUnits: 24, availableQty: 1500, etaHours: 4 },
    { variantId: 'var-amul-taaza-500', wholesalePriceInr: '24.50', moqUnits: 12, availableQty: 480, etaHours: 2 },
    { variantId: 'var-amul-dahi-400', wholesalePriceInr: '31.00', moqUnits: 10, availableQty: 300, etaHours: 3 },
    { variantId: 'var-amul-paneer-200', wholesalePriceInr: '81.50', moqUnits: 10, availableQty: 220, etaHours: 3 },
  ];

  for (const item of wholesaleItems) {
    await prisma.supplierCatalog.upsert({
      where: {
        supplierId_variantId: {
          supplierId: gujaratFoods.id,
          variantId: item.variantId,
        },
      },
      update: {
        wholesalePriceInr: item.wholesalePriceInr,
        moqUnits: item.moqUnits,
        availableQty: item.availableQty,
        etaHours: item.etaHours,
        isActive: true,
      },
      create: {
        supplierId: gujaratFoods.id,
        variantId: item.variantId,
        wholesalePriceInr: item.wholesalePriceInr,
        moqUnits: item.moqUnits,
        availableQty: item.availableQty,
        etaHours: item.etaHours,
        isActive: true,
      },
    });
  }

  await prisma.supplierCatalog.upsert({
    where: {
      supplierId_variantId: {
        supplierId: pendingAgro.id,
        variantId: 'var-oreo-10',
      },
    },
    update: { wholesalePriceInr: '8.20', moqUnits: 12, availableQty: 400, etaHours: 6 },
    create: {
      supplierId: pendingAgro.id,
      variantId: 'var-oreo-10',
      wholesalePriceInr: '8.20',
      moqUnits: 12,
      availableQty: 400,
      etaHours: 6,
    },
  });

  // 6. Test Users across roles
  await prisma.user.upsert({
    where: { phone: '9876500001' },
    update: { passwordHash, tenantId: krishnaShop.id, role: UserRole.SHOP_OWNER },
    create: {
      id: 'user-krishna-owner',
      phone: '9876500001',
      email: 'krishna.kirana@demo.in',
      passwordHash,
      fullName: 'Rameshbhai Patel',
      role: UserRole.SHOP_OWNER,
      tenantId: krishnaShop.id,
    },
  });

  await prisma.user.upsert({
    where: { phone: '9876500002' },
    update: { passwordHash, tenantId: patelSupermart.id, role: UserRole.SHOP_OWNER },
    create: {
      id: 'user-patel-owner',
      phone: '9876500002',
      email: 'patel.supermart@demo.in',
      passwordHash,
      fullName: 'Kiranbhai Patel',
      role: UserRole.SHOP_OWNER,
      tenantId: patelSupermart.id,
    },
  });

  await prisma.user.upsert({
    where: { phone: '9876500003' },
    update: { passwordHash, supplierId: gujaratFoods.id, role: UserRole.DISTRIBUTOR },
    create: {
      id: 'user-gujarat-dist',
      phone: '9876500003',
      email: 'dispatch@gujaratfoods.demo.in',
      passwordHash,
      fullName: 'Maheshbhai Shah',
      role: UserRole.DISTRIBUTOR,
      supplierId: gujaratFoods.id,
    },
  });

  await prisma.user.upsert({
    where: { phone: '9876500004' },
    update: { passwordHash, role: UserRole.ADMIN },
    create: {
      id: 'user-platform-admin',
      phone: '9876500004',
      email: 'admin@kiranaerp.demo.in',
      passwordHash,
      fullName: 'KYC Compliance Admin',
      role: UserRole.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { phone: '9876500005' },
    update: { passwordHash, role: UserRole.BRAND_ANALYST },
    create: {
      id: 'user-brand-analyst',
      phone: '9876500005',
      email: 'insights@amulbrand.demo.in',
      passwordHash,
      fullName: 'Dairy Brand Analyst',
      role: UserRole.BRAND_ANALYST,
    },
  });

  // 7. Initial Append-Only InventoryLedger Rows + Balanced Double-Entry Accounting Rows
  const openingLedgerSeeds = [
    {
      id: 'seed-ledger-krishna-oreo10',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaAmbient.id,
      variantId: 'var-oreo-10',
      qtyDeltaUnits: 40,
      batchNumber: 'OR10-GJ26A',
      expiryDate: addDays(now, 145),
      unitCostInr: '8.60',
      totalCostInr: '344.00',
      notes: 'Opening seeded stock - Oreo ₹10',
    },
    {
      id: 'seed-ledger-krishna-oreo30',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaAmbient.id,
      variantId: 'var-oreo-30',
      qtyDeltaUnits: 20,
      batchNumber: 'OR30-GJ26A',
      expiryDate: addDays(now, 160),
      unitCostInr: '25.80',
      totalCostInr: '516.00',
      notes: 'Opening seeded stock - Oreo ₹30',
    },
    {
      id: 'seed-ledger-krishna-parleg10',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaAmbient.id,
      variantId: 'var-parleg-10',
      qtyDeltaUnits: 30,
      batchNumber: 'PG10-GJ26B',
      expiryDate: addDays(now, 120),
      unitCostInr: '8.75',
      totalCostInr: '262.50',
      notes: 'Opening seeded stock - Parle-G ₹10',
    },
    {
      id: 'seed-ledger-krishna-milk-soon',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaCooler.id,
      variantId: 'var-amul-taaza-500',
      qtyDeltaUnits: 16,
      batchNumber: 'AM-TAAZA-AM1',
      expiryDate: addHours(now, 30), // Near-expiry FEFO critical alert (<48h)
      unitCostInr: '24.50',
      totalCostInr: '392.00',
      notes: 'Opening morning dairy crate (FEFO urgent batch)',
    },
    {
      id: 'seed-ledger-krishna-dahi',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaCooler.id,
      variantId: 'var-amul-dahi-400',
      qtyDeltaUnits: 12,
      batchNumber: 'AM-DAHI-W1',
      expiryDate: addDays(now, 5), // Warning (<7d)
      unitCostInr: '31.00',
      totalCostInr: '372.00',
      notes: 'Opening dairy curd stock',
    },
    {
      id: 'seed-ledger-krishna-paneer',
      tenantId: krishnaShop.id,
      storageZoneId: krishnaCooler.id,
      variantId: 'var-amul-paneer-200',
      qtyDeltaUnits: 10,
      batchNumber: 'AM-PAN-W1',
      expiryDate: addDays(now, 10),
      unitCostInr: '81.50',
      totalCostInr: '815.00',
      notes: 'Opening fresh paneer stock',
    },
    {
      id: 'seed-ledger-patel-oreo10',
      tenantId: patelSupermart.id,
      storageZoneId: patelRack1.id,
      variantId: 'var-oreo-10',
      qtyDeltaUnits: 80,
      batchNumber: 'OR10-AMD01',
      expiryDate: addDays(now, 150),
      unitCostInr: '8.60',
      totalCostInr: '688.00',
      notes: 'Opening stock - Patel Supermart',
    },
    {
      id: 'seed-ledger-patel-milk',
      tenantId: patelSupermart.id,
      storageZoneId: patelFreezer.id,
      variantId: 'var-amul-taaza-500',
      qtyDeltaUnits: 24,
      batchNumber: 'AM-AMD-M1',
      expiryDate: addHours(now, 36),
      unitCostInr: '24.50',
      totalCostInr: '588.00',
      notes: 'Opening dairy crate - Patel Supermart',
    },
  ];

  for (const row of openingLedgerSeeds) {
    await prisma.inventoryLedger.upsert({
      where: { id: row.id },
      update: {},
      create: {
        id: row.id,
        tenantId: row.tenantId,
        storageZoneId: row.storageZoneId,
        variantId: row.variantId,
        movementType: StockMovementType.INWARD_GRN,
        qtyDeltaUnits: row.qtyDeltaUnits,
        batchNumber: row.batchNumber,
        expiryDate: row.expiryDate,
        unitCostInr: row.unitCostInr,
        referenceId: `OPENING-${row.id}`,
        notes: row.notes,
      },
    });

    const txId = `tx-${row.id}`;
    await prisma.accountingEntry.upsert({
      where: { id: `${row.id}-dr` },
      update: {},
      create: {
        id: `${row.id}-dr`,
        tenantId: row.tenantId,
        transactionId: txId,
        accountCode: '1400_INVENTORY',
        accountType: AccountType.ASSET,
        debitInr: row.totalCostInr,
        creditInr: '0.00',
        referenceType: 'GRN',
        referenceId: row.id,
        narration: row.notes,
      },
    });

    await prisma.accountingEntry.upsert({
      where: { id: `${row.id}-cr` },
      update: {},
      create: {
        id: `${row.id}-cr`,
        tenantId: row.tenantId,
        transactionId: txId,
        accountCode: '3001_OPENING_EQUITY',
        accountType: AccountType.EQUITY,
        debitInr: '0.00',
        creditInr: row.totalCostInr,
        referenceType: 'GRN',
        referenceId: row.id,
        narration: row.notes,
      },
    });
  }

  // Seed a sample Udhaar customer for Shree Krishna Kirana
  await prisma.customerAccount.upsert({
    where: {
      tenantId_phone: {
        tenantId: krishnaShop.id,
        phone: '9898011122',
      },
    },
    update: { customerName: 'Kantilal Shah', creditLimit: '5000.00' },
    create: {
      tenantId: krishnaShop.id,
      customerName: 'Kantilal Shah',
      phone: '9898011122',
      creditLimit: '5000.00',
    },
  });

  console.log('\n=================================================');
  console.log('Kirana ERP Seed Complete! Test Login Credentials:');
  console.log('=================================================');
  console.log('1. Shop Owner (Unregistered / Cash Memo - Gandhinagar 382010):');
  console.log('   Shop:     Shree Krishna Kirana');
  console.log('   Phone:    9876500001');
  console.log('   Password: Password@123');
  console.log('');
  console.log('2. Shop Owner (Regular GST - Ahmedabad 380058):');
  console.log('   Shop:     Patel Supermart');
  console.log('   Phone:    9876500002');
  console.log('   Password: Password@123');
  console.log('');
  console.log('3. Verified Distributor (Gujarat Foods Distributors):');
  console.log('   Phone:    9876500003');
  console.log('   Password: Password@123');
  console.log('');
  console.log('4. Platform KYC Admin:');
  console.log('   Phone:    9876500004');
  console.log('   Password: Password@123');
  console.log('');
  console.log('5. Dairy & FMCG Brand Analyst:');
  console.log('   Phone:    9876500005');
  console.log('   Password: Password@123');
  console.log('=================================================\n');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
