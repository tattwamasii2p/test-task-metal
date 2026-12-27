import type { OrderItem } from '@/types/order';

const integerFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const quantityFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const NBSP = '\u00A0';

/**
 * Форматирует целые копейки в строку вида «131 786,00 ₽».
 * Никаких вычислений с плавающей точкой: только целочисленная арифметика.
 */
export function formatKopecks(kopecks: number): string {
  if (!Number.isSafeInteger(kopecks)) {
    throw new RangeError('Сумма в копейках должна быть целым безопасным числом');
  }

  const sign = kopecks < 0 ? '−' : '';
  const absolute = Math.abs(kopecks);
  const rubles = Math.floor(absolute / 100);
  const cents = String(absolute % 100).padStart(2, '0');

  return `${sign}${integerFormatter.format(rubles)},${cents}${NBSP}₽`;
}

/** Форматирует количество без лишних нулей: 8 → «8», 2.5 → «2,5». */
export function formatQuantity(quantity: number): string {
  return quantityFormatter.format(quantity);
}

/** Сумма только по подобранным позициям; остальные статусы в итог не входят. */
export function sumMatchedItems(items: readonly OrderItem[]): number {
  return items.reduce((total, item) => {
    if (item.status !== 'matched') {
      return total;
    }

    if (item.lineTotalKopecks === null) {
      throw new Error(`У подобранной позиции №${item.id} не указана сумма`);
    }

    return total + item.lineTotalKopecks;
  }, 0);
}

export function countMatchedItems(items: readonly OrderItem[]): number {
  return items.filter((item) => item.status === 'matched').length;
}

export function getLineTotal(item: OrderItem): number {
  if (item.unitPriceKopecks === null) {
    throw new Error(`У позиции №${item.id} не указана цена`);
  }

  return item.unitPriceKopecks * item.quantity;
}
