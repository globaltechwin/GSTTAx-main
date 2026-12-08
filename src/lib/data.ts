export interface Company {
  id: number;
  name: string;
  gstNo: string;
  state?: string | null;
  stateCode?: string | null;
  bankName?: string | null;
  bankHolderName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankBranchName?: string | null;
  email: string;
  date: string;
  status?: string;
  ssiNo: string;
  panNo: string;
  phone: string;
  esiNo: string;
  address: string;
  epfNo: string;
  logoUrl?: string | null;
  signatureUrl?: string | null;
  signatureWidth?: number;
  signatureHeight?: number;
  workspace?: WorkspaceSummary | null;
  sealUrl?: string | null;
  sealWidth?: number | null;
  sealHeight?: number | null;
}

export interface WorkspaceSummary {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
}

export interface ToCompany {
  id: number;
  name: string;
  gstNo: string;
  vendorCode: string;
  email?: string | null;
  address?: string | null;
  state?: string | null;
  stateCode?: string | null;
  date: string;
  createdAt?: string;
  updatedAt?: string;
  workspace?: WorkspaceSummary | null;
}

export interface Referral {
  id: number;
  name: string;
  email: string;
  mobile: string;
  date: string;
  workspace?: WorkspaceSummary | null;
}

export interface InvoiceItem {
  id: number;
  description: string;
  hsn: string;
  sac: string;
  quantity: number;
  price: number;
  per: string;
  amount: number;
  gstType?: string | null;
  igstRate?: number | null;
  cgstRate?: number | null;
  sgstRate?: number | null;
}

export interface Invoice {
  id: number;
  orderId: string;
  company: string;
  email: string;
  gst: string;
  amount: string;
  total: string;
  date: string;
  sealUrl?: string | null;
  sealWidth?: number | null;
  sealHeight?: number | null;
}

export interface Purchase {
  id: number;
  companyId?: number | null;
  companyName?: string | null;
  companyAddress?: string | null;
  companyGstin?: string | null;
  companyPanNo?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyState?: string | null;
  companyStateCode?: string | null;
  logoUrl?: string | null;
  signatureUrl?: string | null;
  signatureWidth?: number | null;
  signatureHeight?: number | null;
  sealUrl?: string | null;
  sealWidth?: number | null;
  sealHeight?: number | null;
  termsAndConditions?: string | null;
  company?: { id: number; name: string; stateCode?: string | null; state?: string | null; gstNo?: string | null; panNo?: string | null; phone?: string | null; email?: string | null; address?: string | null; logoUrl?: string | null; signatureUrl?: string | null; signatureWidth?: number | null; signatureHeight?: number | null } | null;
  gstNo: string;
  partyName: string;
  invoiceNo: string;
  invoiceDate: string;
  state: string;
  rate: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalAmount: number;
  items?: Array<{ id: number; productId?: number | null; description: string; hsn?: string | null; quantity: number | string; unit: string; unitPrice: number | string; gstRate: number | string; taxableValue: number | string; igst: number | string; cgst: number | string; sgst: number | string; totalAmount: number | string }>;
  workspace?: WorkspaceSummary | null;
}

export interface AppUser {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  sidebarAccess: string[];
  actionPermissions?: Record<string, Record<string, boolean>>;
  createdAt: string;
  admin?: WorkspaceSummary | null;
}
