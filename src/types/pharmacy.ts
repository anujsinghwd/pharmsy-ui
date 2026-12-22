export type UserRole = 'OWNER' | 'PHARMACIST' | 'BILLING_OPERATOR' | 'STOCK_MANAGER';
export type AccountType = 'PHARMACY_USER' | 'SUPER_ADMIN';

export type SubscriptionPlan =
  | 'TRIAL'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'YEARLY'
  | 'ENTERPRISE';

export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';

export type EffectiveSubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'SUSPENDED';

export interface PharmacySubscriptionState {
  plan: SubscriptionPlan;
  storedStatus: SubscriptionStatus;
  effectiveStatus: EffectiveSubscriptionStatus;
  startsAt: string;
  endsAt: string | null;
  daysRemaining: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  notes: string | null;
  message: string | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PaginatedResponse<T> extends PaginationMeta {
  items: T[];
}

export interface AuthUser {
  id: string;
  accountType?: AccountType;
  pharmacyId: string | null;
  pharmacyName?: string;
  fullName: string;
  username: string;
  email?: string | null;
  role: UserRole | 'SUPER_ADMIN';
  lastLoginAt?: string | null;
  subscription?: PharmacySubscriptionState | null;
}

export interface AuthResponse {
  token: string;
  expiresIn: string;
  user: AuthUser;
}

export interface AuthStatusResponse {
  initialized: boolean;
  tenantCount?: number;
  csrfToken?: string;
}

export interface PharmacyProfile {
  id: string;
  name: string;
  address: string;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string;
  email: string | null;
  gstin: string | null;
  dlNumber: string | null;
  invoicePrefix: string;
  pharmacyCode?: string;
  invoiceNumberSample?: string;
  nextInvoiceNumber: number;
  nearExpiryDays: number;
  defaultLowStockQty: number;
  invoiceFooterNote: string | null;
}

export interface EmployeeUser {
  id: string;
  fullName: string;
  username: string;
  phone: string | null;
  role: UserRole;
  permissions: Record<string, boolean>;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserActivityLog {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  reason: string | null;
  oldValues: unknown;
  newValues: unknown;
  createdAt: string;
  performedBy: {
    id: string;
    fullName: string;
    username: string;
    role: UserRole;
  };
}

export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CREDIT_NOTE';

export type ReturnDisposition = 'RESELLABLE' | 'DAMAGED' | 'OPENED' | 'EXPIRED';

export interface SalesReturnRecord {
  id: string;
  saleInvoiceId?: string | null;
  customerId: string;
  returnNumber: string;
  returnDate: string;
  reason: string;
  refundMode: PaymentMode;
  totalAmount: number;
  customer: {
    id: string;
    name: string;
    phone?: string | null;
  };
  saleInvoice?: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
  } | null;
  items: Array<{
    id: string;
    batchId: string;
    qtyBaseUnits: number;
    disposition: ReturnDisposition;
    unitPrice: number;
    lineTotal: number;
    batch: {
      id: string;
      batchNumber: string;
      expiryDate: string;
      medicine: {
        id: string;
        name: string;
        code: string;
        baseUnit: string;
      };
    };
  }>;
}

export interface MedicineBatch {
  id: string;
  medicineId?: string;
  batchNumber: string;
  mfgDate?: string | null;
  expiryDate: string;
  purchasePrice?: number;
  mrp: number;
  sellingPrice: number;
  availableQtyBaseUnits: number;
  nonSellableQtyBaseUnits?: number;
  isExpired?: boolean;
  isNearExpiry?: boolean;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  brandName?: string;
  genericSalt?: string;
  strength?: string;
  manufacturer?: string;
  category?: string;
  dosageForm?: string;
  packing?: string;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  hsn?: string;
  gstRate: number;
  mrp: number;
  defaultPurchasePrice: number;
  defaultSellingPrice: number;
  barcode?: string;
  scheduleClass?: string;
  minStockLevel: number;
  isActive: boolean;
  batches?: MedicineBatch[];
}

export interface PosCustomer {
  id: string;
  name: string;
  phone?: string | null;
  defaultDiscountPct: number;
  isCreditAllowed: boolean;
  creditLimit: number;
  currentBalance: number;
  isDefaultCash: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  defaultDiscountPct: number;
  isCreditAllowed: boolean;
  creditLimit: number;
  openingBalance: number;
  currentBalance: number;
  isDefaultCash: boolean;
  hasAadhaar?: boolean;
  aadhaarLast4?: string | null;
  aadhaarMasked?: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface CustomerStatementEntry {
  id: string;
  date: string;
  type: 'OPENING' | 'SALE' | 'SALE_CANCELLATION' | 'SALES_RETURN' | 'RECEIPT';
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number;
  notes?: string | null;
}

export interface CustomerLedgerResponse {
  customer: Customer;
  summary: {
    openingBalance: number;
    totalSales: number;
    totalReturns: number;
    totalReceipts: number;
    outstandingBalance: number;
  };
  tabCounts?: {
    statement: number;
    sales: number;
    receipts: number;
  };
  pagination?: PaginationMeta;
  statement: CustomerStatementEntry[];
  sales: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: string;
    status: string;
  }>;
  returns: Array<{
    id: string;
    returnNumber: string;
    returnDate: string;
    reason: string;
    refundMode: PaymentMode;
    totalAmount: number;
  }>;
  receipts: Array<{
    id: string;
    paymentDate: string;
    mode: PaymentMode;
    amount: number;
    referenceNumber?: string | null;
    notes?: string | null;
  }>;
}

export interface SupplierMinimal {
  id: string;
  name: string;
}

export interface SupplierOption {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone: string;
  gstin?: string | null;
  currentBalance: number;
}

export interface PurchaseSummaryItem {
  id: string;
  invoiceDate: string;
  supplierInvoiceNumber: string;
  supplier: { id: string; name: string };
  itemCount: number;
  gstAmount: number;
  totalAmount: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
}

export interface PurchaseSummaryResponse extends PaginatedResponse<PurchaseSummaryItem> {
  summary: {
    invoiceCount: number;
    totalGst: number;
    totalAmount: number;
    totalPaid: number;
    totalPayable: number;
  };
}

export interface PurchaseScanHealthResponse {
  reachable: boolean;
  url: string;
  engine?: string;
  ocrInitialized?: boolean;
  maxFileSizeMb?: number;
  maxPages?: number;
  error?: string;
}

export interface ScannedSupplierMatch {
  id: string;
  name: string;
  gstin: string | null;
  phone: string;
  score: number;
  matchedBy: 'GSTIN' | 'EXACT_NAME' | 'FUZZY_NAME';
}

export interface ScannedMedicineMatch {
  id: string;
  code: string;
  name: string;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  gstRate: number;
  mrp: number;
  defaultPurchasePrice: number;
  defaultSellingPrice: number;
  score: number;
  matchedBy: 'EXACT' | 'NORMALIZED' | 'FUZZY';
}

export interface ScannedPurchaseLineItem {
  srNo: number | null;
  itemName: string;
  pack: string | null;
  batchNumber: string | null;
  expiryRaw: string | null;
  expiryDate: string | null;
  hsn: string | null;
  qty: number | null;
  freeRaw: string | null;
  freeQty: number;
  schemeBase: number | null;
  schemeFree: number | null;
  mrp: number | null;
  rate: number | null;
  effectiveRate: number | null;
  discountPct: number | null;
  gstPct: number | null;
  lineAmount: number | null;
  expectedAmount: number | null;
  mathValid: boolean | null;
  confidence: number;
  warnings: string[];
  sourcePage: number | null;
  matchedMedicine: ScannedMedicineMatch | null;
  medicineCandidates: ScannedMedicineMatch[];
  suggestedPurchaseItem: {
    medicineId: string | null;
    batchNumber: string;
    expiryDate: string | null;
    qty: number;
    freeQty: number;
    isBaseUnit: boolean;
    purchasePrice: number;
    mrp: number;
    sellingPrice: number;
    discountPct: number;
    gstRate: number;
  };
}

export interface ScannedPurchaseBillDraft {
  billKey: string;
  pages: number[];
  printedPageNumbers: number[];
  isDuplicateInUpload: boolean;
  duplicateOfBillKey: string | null;
  duplicateInDb: boolean;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceDateIso: string | null;
  invoiceTime: string | null;
  invoiceType: 'CREDIT' | 'CASH' | 'UNKNOWN';
  supplier: {
    name: string | null;
    gstin: string | null;
    phone: string | null;
    dlNumbers: string[];
  };
  buyer: {
    name: string | null;
    gstin: string | null;
    phone: string | null;
  };
  matchedSupplier: ScannedSupplierMatch | null;
  supplierCandidates: ScannedSupplierMatch[];
  items: ScannedPurchaseLineItem[];
  totals: {
    subtotal: number | null;
    discountAmount: number | null;
    taxableAmount: number | null;
    cgstAmount: number | null;
    sgstAmount: number | null;
    igstAmount: number | null;
    totalTax: number | null;
    roundOff: number | null;
    netAmount: number | null;
    totalQty: number | null;
    totalProducts: number | null;
    mathValid: boolean | null;
  };
  avgConfidence: number;
  warnings: string[];
  status: 'READY' | 'NEEDS_REVIEW' | 'DUPLICATE';
}

export interface PurchaseScanBatchResponse {
  fileName: string;
  totalPages: number;
  uniqueBillsCount: number;
  duplicatePagesCount: number;
  processingMs: number;
  pages: Array<{
    pageNumber: number;
    sourceMode: 'DIGITAL_PDF' | 'OCR';
    rotationApplied: number;
    invoiceNumber: string | null;
    printedPageNo: number | null;
    lineCount: number;
    avgConfidence: number;
    durationMs: number;
    billKey: string;
    warnings: string[];
  }>;
  bills: ScannedPurchaseBillDraft[];
}

export interface PurchaseFormInitialDraft {
  supplierId?: string;
  supplierInvoiceNumber?: string;
  invoiceDate?: string;
  notes?: string;
  sourceLabel?: string;
  scanHints?: string[];
  items: Array<{
    medicineId: string;
    batchNumber: string;
    expiryDate: string;
    qty: string;
    freeQty: string;
    isBaseUnit: boolean;
    purchasePrice: string;
    mrp: string;
    sellingPrice: string;
    discountPct: string;
    gstRate: string;
  }>;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone: string;
  email?: string | null;
  gstin?: string | null;
  address?: string | null;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
  createdAt?: string;
}

export interface SupplierStatementEntry {
  id: string;
  date: string;
  type: 'OPENING' | 'PURCHASE' | 'PURCHASE_RETURN' | 'PAYMENT';
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number;
  notes?: string | null;
}

export interface SupplierLedgerResponse {
  supplier: {
    id: string;
    name: string;
    phone: string;
    gstin?: string | null;
    isActive: boolean;
  };
  summary: {
    openingBalance: number;
    totalPurchases: number;
    totalReturns: number;
    totalPayments: number;
    outstandingBalance: number;
  };
  tabCounts?: {
    statement: number;
    purchases: number;
    payments: number;
  };
  pagination?: PaginationMeta;
  statement: SupplierStatementEntry[];
  purchases: Array<{
    id: string;
    supplierInvoiceNumber: string;
    invoiceDate: string;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: string;
  }>;
  payments: Array<{
    id: string;
    paymentDate: string;
    mode: PaymentMode;
    amount: number;
    referenceNumber?: string | null;
    notes?: string | null;
  }>;
}

export interface PurchaseInvoiceItem {
  id: string;
  medicineId: string;
  batchId: string;
  qtyBaseUnits: number;
  freeQtyBaseUnits: number;
  purchasePrice: number;
  mrp: number;
  discountPct: number;
  gstRate: number;
  gstAmount: number;
  lineTotal: number;
  medicine: {
    id: string;
    name: string;
    code: string;
    baseUnit: string;
    sellingUnit: string;
    conversionFactor: number;
  };
  batch: {
    id: string;
    batchNumber: string;
    expiryDate: string;
    mfgDate?: string | null;
    sellingPrice: number;
    availableQtyBaseUnits?: number;
  };
}

export interface PurchaseInvoice {
  id: string;
  supplierId: string;
  supplierInvoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  discountAmount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
  notes?: string | null;
  supplier: {
    id: string;
    name: string;
    phone?: string;
    gstin?: string | null;
    address?: string | null;
  };
  createdBy?: {
    id: string;
    fullName: string;
  };
  items: PurchaseInvoiceItem[];
}

export interface PurchaseReturnRecord {
  id: string;
  supplierId: string;
  purchaseInvoiceId?: string | null;
  returnNumber: string;
  returnDate: string;
  reason: string;
  totalAmount: number;
  supplier: {
    id: string;
    name: string;
    phone?: string;
  };
  purchaseInvoice?: {
    id: string;
    supplierInvoiceNumber: string;
    invoiceDate: string;
  } | null;
  items: Array<{
    id: string;
    batchId: string;
    qtyBaseUnits: number;
    unitPrice: number;
    lineTotal: number;
    batch: {
      id: string;
      batchNumber: string;
      expiryDate: string;
      medicine: {
        id: string;
        name: string;
        code: string;
        baseUnit: string;
      };
    };
  }>;
}

export type BatchWithMedicine = MedicineBatch & {
  medicineId: string;
  purchasePrice: number;
  medicine: {
    id: string;
    name: string;
    code: string;
    baseUnit: string;
    sellingUnit: string;
    conversionFactor: number;
    isActive: boolean;
  };
};

export interface MedicineStockSummary {
  id: string;
  code: string;
  name: string;
  genericSalt?: string | null;
  manufacturer?: string | null;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  minStockLevel: number;
  batchCount: number;
  availableBaseUnits: number;
  nearExpiryBaseUnits: number;
  expiredBaseUnits: number;
  nonSellableBaseUnits: number;
  stockValue: number;
  isLowStock: boolean;
}

export interface OpeningStockMedicineOption {
  id: string;
  code: string;
  name: string;
  genericSalt?: string | null;
  dosageForm?: string | null;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  gstRate: number;
  mrp: number;
  defaultPurchasePrice: number;
  defaultSellingPrice: number;
}

export interface OpeningStockSaveResponse {
  referenceNo: string;
  createdBatches: number;
  updatedBatches: number;
  skippedBatches: number;
  totalUnitsAdded: number;
  totalValueAdded: number;
}

export interface OpeningStockImportRow {
  rowNumber: number;
  status: 'valid' | 'duplicate' | 'error';
  errors: string[];
  medicineId?: string;
  medicineCode?: string;
  medicineName?: string;
  batchNumber: string;
  mfgDate?: string;
  expiryDate?: string;
  qty?: number;
  isBaseUnit: boolean;
  unitLabel?: string;
  qtyBaseUnits?: number;
  purchasePrice?: number;
  mrp?: number;
  sellingPrice?: number;
  stockValue: number;
}

export interface OpeningStockImportResponse {
  dryRun: boolean;
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  errorCount: number;
  importedCount?: number;
  skippedCount?: number;
  createdBatches?: number;
  updatedBatches?: number;
  referenceNo?: string;
  totalUnitsAdded?: number;
  totalValueAdded: number;
  rows: OpeningStockImportRow[];
}

export interface StockMovementRecord {
  id: string;
  medicineId: string;
  batchId: string;
  movementType: string;
  qtyChangeBaseUnits: number;
  balanceAfterBaseUnits: number;
  referenceType: string;
  referenceId: string;
  reason?: string | null;
  createdAt: string;
  medicine: {
    id: string;
    name: string;
    code: string;
    baseUnit: string;
    sellingUnit: string;
    conversionFactor: number;
  };
  batch: {
    id: string;
    batchNumber: string;
    expiryDate: string;
  };
  createdBy: {
    id: string;
    fullName: string;
    username: string;
    role: UserRole;
  };
}

export interface SaleInvoiceItem {
  id: string;
  medicineId: string;
  batchId: string;
  soldUnitName: string;
  soldQty: number;
  baseUnitsSold: number;
  unitPrice: number;
  discountPct: number;
  gstRate: number;
  gstAmount: number;
  lineTotal: number;
  medicine: {
    id: string;
    name: string;
    code: string;
    hsn?: string | null;
    baseUnit: string;
    sellingUnit: string;
    conversionFactor: number;
  };
  batch: {
    id: string;
    batchNumber: string;
    expiryDate: string;
  };
}

export interface SaleInvoice {
  id: string;
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  itemDiscountTotal: number;
  customerDiscountAmount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
  status: 'FINALIZED' | 'CANCELLED';
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  customer: {
    id: string;
    name: string;
    phone?: string | null;
    address?: string | null;
    isDefaultCash: boolean;
  };
  createdBy?: {
    id: string;
    fullName: string;
  };
  items: SaleInvoiceItem[];
}

export type PaymentDirection = 'CUSTOMER_RECEIPT' | 'SUPPLIER_PAYMENT';

export interface OpenInvoiceOption {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalAmount: number;
  balanceDue: number;
}

export interface PaymentRecord {
  id: string;
  direction: PaymentDirection;
  customerId?: string | null;
  supplierId?: string | null;
  mode: PaymentMode;
  amount: number;
  unallocatedAmount: number;
  referenceNumber?: string | null;
  notes?: string | null;
  paymentDate: string;
  customer?: {
    name: string;
    currentBalance: number;
  } | null;
  supplier?: {
    name: string;
    currentBalance: number;
  } | null;
  allocations: Array<{
    id: string;
    allocatedAmount: number;
    saleInvoice?: {
      invoiceNumber: string;
    } | null;
    purchaseInvoice?: {
      supplierInvoiceNumber: string;
    } | null;
  }>;
}

export interface DailyCashSummary {
  businessDate: string;
  openingCash: number;
  dailySalesTotal: number;
  dailySalesCount: number;
  dailyCreditPending: number;
  cashReceipts: number;
  upiReceipts: number;
  cardReceipts: number;
  bankReceipts: number;
  supplierCashPayments: number;
  cashRefunds: number;
  expectedClosingCash: number;
  physicalClosingCash: number | null;
  cashDifference: number | null;
  discrepancyReason: string | null;
  closedAt: string | null;
  closedBy?: {
    id: string;
    fullName: string;
    username: string;
  } | null;
}

export interface DailyCashHistoryRecord {
  id: string;
  businessDate: string;
  openingCash: number;
  cashSales: number;
  upiSales: number;
  cardSales: number;
  bankSales: number;
  cashRefunds: number;
  supplierCashPayments: number;
  expectedClosingCash: number;
  physicalClosingCash: number | null;
  cashDifference: number | null;
  discrepancyReason: string | null;
  closedAt: string | null;
  closedBy?: {
    id: string;
    fullName: string;
    username: string;
  } | null;
}

export interface DashboardBatchAlert {
  id: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  availableBaseUnits: number;
  baseUnit: string;
}

export interface DashboardSummary {
  todaySales: number;
  todaySalesCount: number;
  todayPurchases: number;
  todayPurchasesCount: number;
  customerReceivable: number;
  supplierPayable: number;
  currentStockValue: number;
  dailyPayments: {
    cashReceived: number;
    upiReceived: number;
    cardReceived: number;
    bankReceived: number;
    cashRefunds: number;
    supplierPaid: number;
  };
  alerts: {
    lowStockCount: number;
    nearExpiryCount: number;
    expiredCount: number;
    lowStockMedicines: Array<{
      id: string;
      name: string;
      baseUnit: string;
      available: number;
      minStockLevel: number;
    }>;
    nearExpiryBatches: DashboardBatchAlert[];
    expiredBatches: DashboardBatchAlert[];
  };
}

export interface MedicineImportError {
  rowIndex: number;
  code: string;
  name: string;
  type: 'VALIDATION' | 'DUPLICATE';
  reason: string;
}

export interface MedicineImportPreviewRow {
  rowIndex: number;
  code: string;
  name: string;
  dosageForm?: string;
  category?: string;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  gstRate: number;
  mrp: number | null;
  defaultPurchasePrice: number | null;
  defaultSellingPrice: number | null;
  status: 'VALID' | 'DUPLICATE' | 'INVALID';
  error?: string;
}

export interface MedicineBulkImportDryRunResponse {
  dryRun: true;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  errorCount: number;
  errors: MedicineImportError[];
  previewRows: MedicineImportPreviewRow[];
}

export interface MedicineBulkImportCommitResponse {
  dryRun: false;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  errorCount: number;
  errors: MedicineImportError[];
}

export interface InventoryAlertBatch {
  id: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  batchNumber: string;
  expiryDate: string;
  availableBaseUnits: number;
  baseUnit: string;
  daysRemaining?: number;
  daysExpired?: number;
}

export interface InventoryLowStockItem {
  id: string;
  code: string;
  name: string;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  available: number;
  minStockLevel: number;
}

export interface InventoryAlertsResponse {
  nearExpiryDays: number;
  counts: {
    lowStock: number;
    nearExpiry: number;
    expired: number;
    total: number;
  };
  lowStockMedicines: InventoryLowStockItem[];
  nearExpiryBatches: InventoryAlertBatch[];
  expiredBatches: InventoryAlertBatch[];
}

export type IntegrationProvider = 'CLOUDINARY';

export interface CloudinaryIntegrationConfig {
  provider: IntegrationProvider;
  isConfigured: boolean;
  isEnabled: boolean;
  cloudName: string | null;
  folder: string | null;
  uploadPreset: string | null;
  apiKeyMasked: string | null;
  hasApiSecret: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'CONNECTED' | 'FAILED' | null;
  lastTestMessage: string | null;
  updatedAt: string | null;
  configuredBy: {
    id: string;
    fullName: string;
    username: string;
  } | null;
}

export interface IntegrationsSummaryResponse {
  cloudinary: CloudinaryIntegrationConfig;
}

export interface CloudinaryTestResult {
  ok: boolean;
  status: 'CONNECTED' | 'FAILED';
  message: string;
  cloudName: string;
  testedAt: string;
}

export type DocumentCategory =
  | 'DRUG_LICENSE_20'
  | 'DRUG_LICENSE_21'
  | 'PHARMACIST_REGISTRATION'
  | 'GST_CERTIFICATE'
  | 'SHOP_ESTABLISHMENT'
  | 'FSSAI_LICENSE'
  | 'TRADE_LICENSE'
  | 'FIRE_NOC'
  | 'BMW_AUTHORIZATION'
  | 'LEASE_AGREEMENT'
  | 'INSURANCE_POLICY'
  | 'NARCOTIC_PERMIT'
  | 'PAN_TAN'
  | 'OTHER';

export type DocumentExpiryStatus = 'EXPIRED' | 'EXPIRING_SOON' | 'VALID' | 'NO_EXPIRY';

export interface BusinessDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  documentNumber: string | null;
  issuingAuthority: string | null;
  holderName: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  reminderDays: number;
  notes: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  cloudinaryPublicId: string;
  cloudinaryUrl: string;
  cloudinaryResourceType: string;
  cloudinaryFormat: string | null;
  expiryStatus: DocumentExpiryStatus;
  daysRemaining: number | null;
  uploadedBy: {
    id: string;
    fullName: string;
    username: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BusinessDocumentsSummary {
  total: number;
  expired: number;
  expiringSoon: number;
  valid: number;
  noExpiry: number;
}

export interface BusinessDocumentsResponse extends PaginatedResponse<BusinessDocument> {
  summary: BusinessDocumentsSummary;
}

export interface DocumentExpiryAlertsResponse {
  counts: {
    expired: number;
    expiringSoon: number;
    total: number;
  };
  expiredDocuments: BusinessDocument[];
  expiringSoonDocuments: BusinessDocument[];
}

export interface SuperAdminOwnerUser {
  id: string;
  fullName: string;
  username: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SuperAdminPharmacyItem {
  id: string;
  name: string;
  address: string;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string;
  email: string | null;
  gstin: string | null;
  dlNumber: string | null;
  invoicePrefix: string;
  nearExpiryDays: number;
  defaultLowStockQty: number;
  invoiceFooterNote: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  subscription: PharmacySubscriptionState;
  owners: SuperAdminOwnerUser[];
  counts: {
    users: number;
    medicines: number;
    sales: number;
    businessDocuments: number;
  };
}

export interface SuperAdminPharmaciesSummary {
  totalPharmacies: number;
  activePharmacies: number;
  inactivePharmacies: number;
  trialSubscriptions: number;
  activeSubscriptions: number;
  expiringSoonSubscriptions: number;
  expiredSubscriptions: number;
  suspendedSubscriptions: number;
  totalOwners: number;
}

export interface SuperAdminPharmaciesResponse
  extends PaginatedResponse<SuperAdminPharmacyItem> {
  summary: SuperAdminPharmaciesSummary;
}

export interface SuperAdminAuditLogItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  reason: string | null;
  oldValues: unknown;
  newValues: unknown;
  createdAt: string;
  superAdmin: {
    id: string;
    fullName: string;
    username: string;
  };
  pharmacy: {
    id: string;
    name: string;
  } | null;
}
