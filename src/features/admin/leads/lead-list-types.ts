export type LeadListItem = {
  id: number;
  customerName: string;
  address: string;
  phone: string;
  contractNumber: string;
  contractDate: string | null;
  clientComment: string;
  totalPrice: number;
  status: string;
  arrivalDate?: string | null;
  invoiceNumber?: string;
  measureNote?: string;
  firstProductName?: string;
  firstProductItemId?: number | null;
  installId?: number | null;
  installDate?: string | null;
  installEndDate?: string | null;
  deliveryId?: number | null;
  deliveryDate?: string | null;
  deliveryEndDate?: string | null;
  createdAt: string;
  items?: Array<{ name?: string }>;
};

export type LeadLineItem = {
  id: number;
  name: string;
  sku?: string;
  color?: string;
  price: number;
  quantity: number;
};