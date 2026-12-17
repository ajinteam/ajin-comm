
export enum MainCategory {
  ORDER = '주문서',
  INVOICE = '송장',
  PURCHASE = '발주서',
  INJECTION_ORDER_MAIN = '사출발주서 메인카테고리',
  VIETNAM = 'VN베트남',
  STORAGE = '파일관리',
  NATIONAL_INVOICE = '국제인보이스',
  SHIPPING_REPORT = '출하보고서',
  INJECTION_SEARCH = 'INJECTION SEARCH'
}

export enum OrderSubCategory {
  CREATE = '주문서작성',
  PENDING = '결재대기',
  REJECTED = '결재반송',
  APPROVED = '결재완료',
  APPROVED_SEOUL = '서울(완료)',
  APPROVED_DAECHEON = '대천(완료)',
  APPROVED_VIETNAM = '베트남(완료)'
}

export enum InvoiceSubCategory {
  CREATE = '송장작성',
  TEMPORARY = '송장임시',
  COMPLETED = '송장완료',
  SEOUL = '서울',
  DAECHEON = '대천',
  VIETNAM = '베트남'
}

export enum PurchaseOrderSubCategory {
  INJECTION_ORDER = 'Injection 발주서',
  CREATE = 'PO 발주서작성',
  PO1 = '사출발주서',
  PO1_TEMP = '사출발주서 임시저장',
  PO2 = '인쇄발주서',
  PO2_TEMP = '인쇄발주서 임시저장',
  PO3 = '메탈발주서',
  PO3_TEMP = '메탈발주서 임시저장',
  PENDING = 'PO 결재대기',
  DESIGN_PENDING = '설계 결재대기',
  DIRECTOR_PENDING = '이사 결재대기',
  CEO_PENDING = '대표 결재대기',
  REJECTED = 'PO 결재반송',
  APPROVED = 'PO 결재완료',
  ARCHIVE = '수신처별 보관함',
  UPLOAD = '파일 업로드'
}

export enum VietnamSubCategory {
  CREATE_ROOT = 'VN작성',
  ORDER = 'VN주문서',
  METAL_ORDER = 'VN METAL발주서',
  PAYMENT = 'VN지불요청서',
  TEMPORARY = 'VN임시저장',
  PENDING = 'VN결재대기',
  REJECTED = 'VN결재반송',
  COMPLETED_ROOT = 'VN결재완료',
  ORDER_COMPLETED = 'VN주문서완료',
  METAL_ORDER_COMPLETED = 'VN METAL발주서완료',
  PAYMENT_COMPLETED = 'VN지불요청서완료'
}

export interface VnVendorInfo {
  name: string;
  address: string;
  taxId: string;
  tel?: string;
}

export interface VnBankVendorInfo {
  beneficiary: string;
  accountNo: string;
  bank: string;
  bankAddr: string;
}

export interface StampInfo {
  userId: string;
  timestamp: string;
}

export interface Announcement {
  id: string;
  content: string;
  date: string;
  authorInitials?: string;
  isNew?: boolean;
}

export interface OrderRow {
  id: string;
  dept: string;
  model: string;
  itemName: string;
  price: string;
  unitPrice: string;
  amount?: string;
  remarks: string;
  fileUrl?: string; // New: Link to a PDF file in storage
  isDeleted?: boolean;
  changedFields?: string[]; // Tracking fields changed since rejection
  modLog?: {
    userId: string;
    timestamp: string;
    type: 'EDIT' | 'DELETE';
  };
  s?: string;
  cty?: string;
  material?: string;
  vendor?: string;
  injectionVendor?: string;
  orderQty?: string;
  qty?: string;
  extra?: string;
  extraAmount?: string;
  remarksRSP?: string;
}

export interface VietnamOrderRow {
  id: string;
  itemName: string;
  drawingNo?: string;
  specification?: string;
  image?: string; // base64
  fileUrl?: string; // PDF link
  unit: string;
  qty: string;
  unitPrice: string;
  amount: string;
  remarks: string;
  changedFields?: string[];
}

export interface VietnamOrderItem {
  id: string;
  title: string;
  type: 'ORDER' | 'PAYMENT' | 'METAL';
  date: string;
  clientName: string;
  clientAddress: string;
  taxId: string;
  deliveryAddress: string;
  clientTel?: string;
  writerName?: string;
  modelName?: string;
  beneficiary?: string;
  accountNo?: string;
  bank?: string;
  bankAddr?: string;
  vatRate?: number;
  remark?: string;
  rows: VietnamOrderRow[];
  status: VietnamSubCategory;
  authorId: string;
  createdAt: string;
  rejectReason?: string;
  rejectLog?: StampInfo;
  merges?: Record<string, { rS: number, cS: number }>;
  aligns?: Record<string, 'left' | 'center' | 'right'>;
  borders?: Record<string, { t?: string, b?: string, l?: string, r?: string }>;
  weights?: Record<string, 'normal' | 'bold'>;
  stamps: {
    writer?: StampInfo;
    head?: StampInfo;
    ceo?: StampInfo;
    final?: StampInfo;
  };
}

export interface OrderItem {
  id: string;
  title: string;
  location: 'SEOUL' | 'DAECHEON' | 'VIETNAM';
  usageLocation?: string;
  status: OrderSubCategory;
  authorId: string;
  date: string;
  rows: OrderRow[];
  rejectReason?: string;
  rejectLog?: StampInfo;
  stamps: {
    writer?: StampInfo;
    manager?: StampInfo;
    head?: StampInfo;
    director?: StampInfo;
    final?: StampInfo;
  };
  skipManager?: boolean;
  skipHead?: boolean;
  createdAt: string;
  merges?: Record<string, { rS: number, cS: number }>;
  aligns?: Record<string, 'left' | 'center' | 'right'>;
  borders?: Record<string, { t?: string, b?: string, l?: string, r?: string }>;
}

export interface PurchaseOrderNote {
  label: string;
  content: string;
}

export interface PurchaseOrderItem {
  id: string;
  code: string; 
  title: string;
  type: string; 
  recipient?: string; 
  telFax?: string; 
  reference?: string; 
  senderName?: string; 
  senderPerson?: string; 
  status: PurchaseOrderSubCategory;
  authorId: string;
  date: string;
  createdAt: string;
  rows: OrderRow[];
  notes?: PurchaseOrderNote[];
  rejectReason?: string; 
  rejectLog?: StampInfo; 
  fileUrl?: string; 
  headerRows?: string[];
  merges?: Record<string, { rS: number, cS: number }>;
  aligns?: Record<string, 'left' | 'center' | 'right'>;
  borders?: Record<string, { t?: string, b?: string, l?: string, r?: string }>;
  weights?: Record<string, 'normal' | 'bold'>;
  isResubmitted?: boolean;
  hideInjectionColumn?: boolean;
  rejectionSnapshot?: {
    title: string;
    recipient?: string;
    telFax?: string;
    reference?: string;
    senderName?: string;
    senderPerson?: string;
    date: string;
    rows: OrderRow[];
    notes?: PurchaseOrderNote[];
    headerRows?: string[];
  };
  stamps: {
    writer?: StampInfo;   
    design?: StampInfo;   
    director?: StampInfo; 
    ceo?: StampInfo;      
    final?: StampInfo;    
  };
  skipDesign?: boolean;
  skipDirector?: boolean;
  skipCeo?: boolean;
  archiveMemo?: string;
  archiveMemoAuthorId?: string;
  archiveMemoAuthorName?: string;
  archiveMemoUpdatedAt?: string;
}

export interface InvoiceRow {
  id: string;
  model: string;
  drawingNo: string;
  itemName: string;
  qty: string;
  qtyExtra: string; 
  completionExtra: string; 
  completionStatus: string; 
  qtyConfirm?: StampInfo;
  remarks: string;
  isDeleted?: boolean;
  changedFields?: string[];
  prevValues?: Record<string, string>;
  modLog?: {
    userId: string;
    timestamp: string;
    type: 'DELETE' | 'EDIT';
  };
}

export interface InvoiceEditChange {
  target: string;
  field: string;
  before: string;
  after: string;
}

export interface InvoiceEditHistoryEntry {
  userId: string;
  timestamp: string;
  changes: InvoiceEditChange[];
}

export interface InvoiceItem {
  id: string;
  title: string; 
  date: string;
  recipient: 'SEOUL' | 'DAECHEON' | 'VIETNAM';
  cargoInfo: string;
  rows: InvoiceRow[];
  weight: string;
  boxQty: string;
  authorId: string;
  createdAt: string;
  isTemporary?: boolean;
  status?: string;
  merges?: Record<string, { rS: number, cS: number }>;
  aligns?: Record<string, 'left' | 'center' | 'right'>; 
  borders?: Record<string, { t?: string, b?: string, l?: string, r?: string }>;
  stamps?: {
    writer?: StampInfo;
    final?: StampInfo;
  };
  changedHeaderFields?: string[];
  prevHeaderValues?: Record<string, string>;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  editHistory?: InvoiceEditHistoryEntry[];
}

export enum NationalInvoiceSubCategory {
  CREATE = 'invoice_create',
  TEMPORARY = 'invoice_draft',
  COMPLETED = 'invoice_complete',
  PACKING_LABEL = 'invoice_packing_label'
}

export interface PackingLabelItemRow {
  name: string;
  qty: string;
  unit?: string;
}

export interface PackingLabelBox {
  id: string;
  cartonNo: string; // e.g. "1", "2", "6"
  model: string; // e.g. "MODEL TRAIN PARTS"
  items: PackingLabelItemRow[];
  madeIn: string; // "KOREA"
  layoutType: '4-UP' | '2-UP';
  printCount?: number; // Number of label copies to print (default 1)
}

export interface PackingLabelDoc {
  id: string;
  status: NationalInvoiceSubCategory.PACKING_LABEL;
  invoiceId?: string;
  invoiceNo?: string;
  date: string; // "2026-09-29"
  recipient: string; // e.g. "AJIN TRAIN VINA CO., LTD"
  authorId: string;
  authorInitials?: string;
  createdAt: string;
  updatedAt?: string;
  defaultLayout: '4-UP' | '2-UP';
  boxes: PackingLabelBox[];
}

export enum ShippingReportSubCategory {
  CREATE = 'shipment_create',
  TEMPORARY = 'shipment_draft',
  COMPLETED = 'shipment_complete'
}

export enum InjectionOrderSubCategory {
  CREATE = '사출발주서',
  TEMPORARY = '사출 임시',
  PENDING = '사출 결재대기',
  REJECTED = '사출 반송',
  APPROVED = '사출 결재완료',
  DESTINATION = 'AJ사출발주',
  INBOX = '사출 수신함'
}

export interface NationalInvoiceRow {
  id: string;
  type: 'ITEM' | 'HEADER' | 'TOTAL';
  pkgNo?: string;
  description?: string;
  quantity?: string;
  unit?: string;
  proc?: string;
  procAmount?: string;
  price?: string;
  amount?: string;
  headerLeft?: string;
  headerRight?: string;
  fontSize?: number;
  isBold?: boolean;
  unitBreakdown?: string;

  // Independent fields for Packing List
  plPkgNo?: string;
  plProc?: string;
  plProcAmount?: string;
  plPrice?: string;
  plAmount?: string;
}

export interface NationalInvoiceItem {
  id: string;
  status: NationalInvoiceSubCategory;
  authorId: string;
  createdAt: string;
  
  invoiceType: 'SAMPLE' | 'COMMERCIAL' | 'PROFORMA' | 'NON-COMMERCIAL';
  currency: 'USD' | 'EUR' | 'KRW' | 'JPY' | 'VND';
  currencySymbol: string;
  
  // Header Info
  shipperName: string;
  shipperAddress: string;
  idCode: string;
  invoiceNo: string;
  invoiceDate: string;
  pageNo: string;
  plPageNo?: string;
  consigneeName: string;
  consigneeAddress: string;
  consigneeTaxId?: string;
  consigneeTel?: string;
  consigneeAttn?: string;
  poNo: string;
  factoryOutDate: string;
  buyer: string;
  otherRef: string;
  
  // Transport Info
  departureDate: string;
  vesselFlight: string;
  from: string;
  to: string;
  deliveryTerms: string;
  
  // Table
  rows: NationalInvoiceRow[];
  packingRows?: NationalInvoiceRow[];
  totalQuantity: string;
  totalQuantityBreakdown?: string;
  totalAmount: string;
  totalProcAmount?: string;
  
  // Packing List Totals
  plTotalCtQty?: string;
  plTotalNetWeight?: string;
  plTotalGrossWeight?: string;
  plTotalCbm?: string;
  
  // Footer
  trackingNo?: string;
  remarks?: string;
  plRemarks?: string;
  plExtraRemarks?: string;
  plShipperAddress?: string;
  plConsigneeAddress?: string;
  footerTel?: string;
  footerFax?: string;
  signedBy: string;
  signedTitle: string;
  signatureName: string;
  showTrackingNo?: boolean;
  showRemarks?: boolean;
  showPlRemarks?: boolean;
  showPlExtraRemarks?: boolean;
  shippingMarkType?: string;
  packingPackageType?: 'CTN' | 'PLT';
  authorInitials?: string;
  completedByInitials?: string;
  completedAt?: string;
  modifiedByInitials?: string;
  modifiedAt?: string;
  originalData?: any;
}

export interface NationalEntity {
  id: string;
  type: 'SHIPPER' | 'CONSIGNEE' | 'SIGNATURE';
  name: string;
  content: string; // Address or Title
  extra?: string; // ID Code or Signature Name
  taxId?: string;
  tel?: string;
  attn?: string;
}

export interface ShippingReportRow {
  id: string;
  no: string;
  hsCode: string;
  itemNo: string;
  itemName: string;
  qty: string;
  image: string; // base64 or URL
  imageScale?: number; // 20 ~ 100 (%)
  size: string;
  remarks: string;
  boxInfo: string;
  boxQty: string;
  memo?: string;
  modifications?: Record<string, {
    initials: string;
    date: string;
    prevValue?: string;
  }>;
}

export interface ShippingReportRevision {
  initials: string;
  date: string;
  changeCount?: number;
  action?: string;
}

export interface ShippingReportItem {
  id: string;
  status: ShippingReportSubCategory;
  authorId: string;
  createdAt: string;
  dataDate: string;
  model: string;
  rows: ShippingReportRow[];
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  revisionHistory?: ShippingReportRevision[];
}

export interface UserAccount {
  id: string;
  loginId: string;
  initials: string; 
  createdAt: string;
  allowedMenus?: string[];
  englishMode?: boolean;
}

export type ViewState = 
  | { type: 'DASHBOARD' }
  | { type: 'ORDER', sub: OrderSubCategory }
  | { type: 'INVOICE', sub: InvoiceSubCategory }
  | { type: 'PURCHASE', sub: PurchaseOrderSubCategory }
  | { type: 'INJECTION_ORDER_MAIN', sub: InjectionOrderSubCategory }
  | { type: 'INJECTION_SEARCH' }
  | { type: 'VIETNAM', sub: VietnamSubCategory }
  | { type: 'NATIONAL_INVOICE', sub: NationalInvoiceSubCategory, editId?: string }
  | { type: 'SHIPPING_REPORT', sub: ShippingReportSubCategory, editId?: string }
  | { type: 'STORAGE' }
  | { type: 'NOTICE_BOARD' }
  | { type: 'TRASH' }
  | { type: 'SETTINGS' };
