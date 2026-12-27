import { describe, expect, it } from 'vitest';
import {
  countMatchedItems,
  formatKopecks,
  formatQuantity,
  getLineTotal,
  sumMatchedItems,
} from '@/domain/money';
import { createSeedOrder } from '@/mock/data/seed';
import type { OrderItem } from '@/types/order';
import { normalizeSpaces } from './helpers';

function makeItem(overrides: Partial<OrderItem> = {}): OrderItem {
  return {
    id: 1,
    clientName: 'Позиция',
    supplierName: 'Поставщик',
    supplierSku: 'SKU-1',
    quantity: 1,
    unit: 'шт.',
    unitPriceKopecks: 10000,
    lineTotalKopecks: 10000,
    shippingEta: '2-3 рабочих дня после оплаты',
    status: 'matched',
    note: null,
    ...overrides,
  };
}

describe('formatKopecks', () => {
  it('форматирует контрольную сумму в «131 786,00 ₽»', () => {
    expect(normalizeSpaces(formatKopecks(13178600))).toBe('131 786,00 ₽');
  });

  it('сохраняет ведущий ноль в копейках и разделитель тысяч', () => {
    expect(normalizeSpaces(formatKopecks(0))).toBe('0,00 ₽');
    expect(normalizeSpaces(formatKopecks(5))).toBe('0,05 ₽');
    expect(normalizeSpaces(formatKopecks(100))).toBe('1,00 ₽');
    expect(normalizeSpaces(formatKopecks(123456789))).toBe('1 234 567,89 ₽');
  });

  it('форматирует отрицательные суммы знаком минус', () => {
    expect(normalizeSpaces(formatKopecks(-150))).toBe('−1,50 ₽');
  });

  it('отклоняет дробные и небезопасные значения', () => {
    expect(() => formatKopecks(10.5)).toThrow(RangeError);
    expect(() => formatKopecks(Number.NaN)).toThrow(RangeError);
    expect(() => formatKopecks(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => formatKopecks(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe('formatQuantity', () => {
  it('не выводит лишние нули', () => {
    expect(formatQuantity(8)).toBe('8');
    expect(formatQuantity(2.5)).toBe('2,5');
  });
});

describe('sumMatchedItems / countMatchedItems', () => {
  it('складывает только подобранные позиции', () => {
    const items = [
      makeItem({ id: 1, lineTotalKopecks: 100000 }),
      makeItem({ id: 2, lineTotalKopecks: 250050 }),
      makeItem({ id: 3, lineTotalKopecks: null, unitPriceKopecks: null, status: 'pending' }),
      makeItem({ id: 4, lineTotalKopecks: null, unitPriceKopecks: null, status: 'clarification' }),
      makeItem({ id: 5, lineTotalKopecks: null, unitPriceKopecks: null, status: 'excluded' }),
    ];

    expect(sumMatchedItems(items)).toBe(350050);
    expect(countMatchedItems(items)).toBe(2);
  });

  it('не учитывает lineTotalKopecks у не-подобранных позиций, даже если поле заполнено', () => {
    const items = [
      makeItem({ id: 1, lineTotalKopecks: 100000 }),
      makeItem({ id: 2, lineTotalKopecks: 999999, unitPriceKopecks: 999999, status: 'pending' }),
      makeItem({ id: 3, lineTotalKopecks: 888888, unitPriceKopecks: 888888, status: 'excluded' }),
    ];

    expect(sumMatchedItems(items)).toBe(100000);
    expect(countMatchedItems(items)).toBe(1);
  });

  it('падает, если у подобранной позиции отсутствует сумма', () => {
    const items = [makeItem({ id: 7, lineTotalKopecks: null })];

    expect(() => sumMatchedItems(items)).toThrow(/позиции №7/);
  });

  it('для seed-заявки сумма равна 13 178 600 копейкам', () => {
    const order = createSeedOrder();

    expect(sumMatchedItems(order.items)).toBe(13178600);
    expect(order.totalKopecks).toBe(13178600);
    expect(countMatchedItems(order.items)).toBe(9);
  });
});

describe('getLineTotal', () => {
  it('умножает целую цену на количество', () => {
    expect(getLineTotal(makeItem({ unitPriceKopecks: 203800, quantity: 8 }))).toBe(1630400);
  });

  it('падает при отсутствии цены', () => {
    expect(() => getLineTotal(makeItem({ unitPriceKopecks: null }))).toThrow(/позиции №1/);
  });
});
