import rawOrderJson from './order.json';
import { ORDER_ID } from '@/domain/constants';
import { countMatchedItems, sumMatchedItems } from '@/domain/money';
import type { Invoice, Order, OrderItem, Payer, RawOrder, RawOrderItem } from '@/types/order';

const rawOrder = rawOrderJson as RawOrder;

if (rawOrder.number !== ORDER_ID) {
  throw new Error(`Ожидалась заявка №${ORDER_ID}, получена №${rawOrder.number}`);
}

function mapRawItemStatus(status: RawOrderItem['status']): 'matched' | 'pending' {
  if (status === 'matched' || status === 'pending') {
    return status;
  }

  throw new Error(`Неизвестный статус позиции в учебных данных: ${String(status)}`);
}

/** Возвращает новые объекты позиций из исходного order.json без изменения значений. */
export function createSeedItems(): OrderItem[] {
  return rawOrder.items.map((item) => ({
    id: item.id,
    clientName: item.clientName,
    supplierName: item.supplierName,
    supplierSku: item.supplierSku,
    quantity: item.quantity,
    unit: item.unit,
    unitPriceKopecks: item.unitPriceKopecks,
    lineTotalKopecks: item.lineTotalKopecks,
    shippingEta: item.shippingEta,
    status: mapRawItemStatus(item.status),
    note: null,
  }));
}

export function clonePayer(): Payer {
  return { ...rawOrder.payer };
}

export function cloneInvoice(): Invoice {
  return { ...rawOrder.invoice };
}

/**
 * Исходное состояние заявки: точно соответствует order.json
 * (offer_ready + unpaid, 9 подобранных позиций, 1 ожидает подбора).
 */
export function createSeedOrder(): Order {
  const items = createSeedItems();
  const totalKopecks = sumMatchedItems(items);

  if (totalKopecks !== rawOrder.totalKopecks) {
    throw new Error(
      `Сумма подобранных позиций (${totalKopecks}) не совпадает с order.json (${rawOrder.totalKopecks})`,
    );
  }

  if (items.length !== rawOrder.totalCount) {
    throw new Error(
      `Количество позиций (${items.length}) не совпадает с order.json (${rawOrder.totalCount})`,
    );
  }

  return {
    number: rawOrder.number,
    processingStatus: 'offer_ready',
    paymentStatus: 'unpaid',
    summaryMode: 'invoiced',
    payer: clonePayer(),
    invoice: cloneInvoice(),
    items,
    totalKopecks,
    matchedCount: countMatchedItems(items),
    totalCount: items.length,
    currency: 'RUB',
    scenario: 'offer_ready',
  };
}

export const RAW_ORDER_TOTAL_KOPECKS = rawOrder.totalKopecks;
export const RAW_ORDER_TOTAL_COUNT = rawOrder.totalCount;
export const RAW_ORDER_PROCESSED_COUNT = rawOrder.processedCount;
