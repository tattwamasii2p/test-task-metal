export type ProcessingStatus =
  'received' | 'matching' | 'clarification' | 'offer_ready' | 'fulfillment' | 'completed';

export type PaymentStatus = 'not_invoiced' | 'unpaid' | 'paid';

export type ItemStatus = 'matched' | 'pending' | 'clarification' | 'excluded';

export type SummaryMode = 'not_formed' | 'preliminary' | 'invoiced';

export type DemoScenarioId =
  'received' | 'matching' | 'clarification' | 'offer_ready' | 'fulfillment' | 'completed';

export type StatusTone = 'neutral' | 'info' | 'brand' | 'attention' | 'success';

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
  isFictional: boolean;
  note: string;
}

export interface Invoice {
  number: string;
  filename: string;
  url: string;
  isTraining: boolean;
  note: string;
}

export interface OrderItem {
  id: number;
  clientName: string;
  supplierName: string | null;
  supplierSku: string | null;
  quantity: number;
  unit: string;
  unitPriceKopecks: number | null;
  lineTotalKopecks: number | null;
  shippingEta: string | null;
  status: ItemStatus;
  note: string | null;
}

export interface Order {
  number: string;
  processingStatus: ProcessingStatus;
  paymentStatus: PaymentStatus;
  summaryMode: SummaryMode;
  payer: Payer;
  invoice: Invoice | null;
  items: OrderItem[];
  totalKopecks: number;
  matchedCount: number;
  totalCount: number;
  currency: 'RUB';
  scenario: DemoScenarioId;
}

/** Исходная структура order.json из учебных материалов. */
export interface RawOrderItem {
  id: number;
  clientName: string;
  supplierName: string | null;
  supplierSku: string | null;
  quantity: number;
  unit: string;
  unitPriceKopecks: number | null;
  lineTotalKopecks: number | null;
  shippingEta: string | null;
  status: 'matched' | 'pending';
}

export interface RawOrder {
  number: string;
  paymentStatus: 'unpaid';
  processedCount: number;
  totalCount: number;
  currency: 'RUB';
  totalKopecks: number;
  payer: Payer;
  invoice: Invoice;
  items: RawOrderItem[];
  processingNote: string;
}
