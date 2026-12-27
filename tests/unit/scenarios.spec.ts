import { describe, expect, it } from 'vitest';
import { countMatchedItems, getLineTotal, sumMatchedItems } from '@/domain/money';
import rawOrderJson from '@/mock/data/order.json';
import {
  RAW_ORDER_PROCESSED_COUNT,
  RAW_ORDER_TOTAL_COUNT,
  RAW_ORDER_TOTAL_KOPECKS,
  createSeedOrder,
} from '@/mock/data/seed';
import { buildAllScenarios, buildScenario } from '@/mock/scenarios';
import type { DemoScenarioId, Order, RawOrder } from '@/types/order';

const rawOrder = rawOrderJson as RawOrder;
const ALL_SCENARIOS = Object.keys(buildAllScenarios()) as DemoScenarioId[];

function itemsWithStatus(order: Order, status: Order['items'][number]['status']) {
  return order.items.filter((item) => item.status === status);
}

describe('seed из order.json', () => {
  it('переносит исходные значения без изменений', () => {
    const order = createSeedOrder();

    expect(RAW_ORDER_TOTAL_KOPECKS).toBe(13178600);
    expect(RAW_ORDER_TOTAL_COUNT).toBe(10);
    expect(RAW_ORDER_PROCESSED_COUNT).toBe(9);
    expect(order.number).toBe('853933');
    expect(order.currency).toBe('RUB');
    expect(order.payer).toEqual(rawOrder.payer);
    expect(order.invoice).toEqual(rawOrder.invoice);
    expect(order.totalKopecks).toBe(rawOrder.totalKopecks);
    expect(order.items).toHaveLength(rawOrder.items.length);
  });

  it('воспроизводит каждую позицию исходного order.json', () => {
    const order = createSeedOrder();

    order.items.forEach((item, index) => {
      const rawItem = rawOrder.items[index];
      expect(rawItem).toBeDefined();

      expect({
        id: item.id,
        clientName: item.clientName,
        supplierName: item.supplierName,
        supplierSku: item.supplierSku,
        quantity: item.quantity,
        unit: item.unit,
        unitPriceKopecks: item.unitPriceKopecks,
        lineTotalKopecks: item.lineTotalKopecks,
        shippingEta: item.shippingEta,
        status: item.status,
        note: item.note,
      }).toEqual({ ...rawItem, note: null });
    });
  });
});

describe('инварианты сценариев', () => {
  it('offer_ready (по умолчанию) точно соответствует order.json', () => {
    const order = buildScenario('offer_ready');

    expect(order.processingStatus).toBe('offer_ready');
    expect(order.paymentStatus).toBe('unpaid');
    expect(order.summaryMode).toBe('invoiced');
    expect(order.invoice).toEqual(rawOrder.invoice);
    expect(order.matchedCount).toBe(9);
    expect(order.totalCount).toBe(10);
    expect(countMatchedItems(order.items)).toBe(9);
    expect(itemsWithStatus(order, 'matched')).toHaveLength(9);
    expect(itemsWithStatus(order, 'pending')).toHaveLength(1);
    expect(order.totalKopecks).toBe(13178600);
    expect(order.scenario).toBe('offer_ready');

    const pendingItem = order.items.find((item) => item.id === 10);
    expect(pendingItem).toMatchObject({
      clientName: 'Тройник DN160/110 45°',
      quantity: 4,
      unit: 'шт.',
      unitPriceKopecks: null,
      lineTotalKopecks: null,
      shippingEta: null,
      status: 'pending',
    });
  });

  it('received: ничего не подобрано, итог не сформирован, счёта нет', () => {
    const order = buildScenario('received');

    expect(order.processingStatus).toBe('received');
    expect(order.paymentStatus).toBe('not_invoiced');
    expect(order.summaryMode).toBe('not_formed');
    expect(order.invoice).toBeNull();
    expect(order.matchedCount).toBe(0);
    expect(order.totalKopecks).toBe(0);
    expect(itemsWithStatus(order, 'pending')).toHaveLength(10);
    expect(order.items.every((item) => item.unitPriceKopecks === null)).toBe(true);
  });

  it('matching: 6 подобранных позиций и 6 432 400 копеек', () => {
    const order = buildScenario('matching');

    expect(order.processingStatus).toBe('matching');
    expect(order.paymentStatus).toBe('not_invoiced');
    expect(order.summaryMode).toBe('preliminary');
    expect(order.invoice).toBeNull();
    expect(order.matchedCount).toBe(6);
    expect(order.totalKopecks).toBe(6432400);
    expect(sumMatchedItems(order.items)).toBe(6432400);
    expect(itemsWithStatus(order, 'matched').map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(itemsWithStatus(order, 'pending').map((item) => item.id)).toEqual([7, 8, 9, 10]);
  });

  it('clarification: 9 подобранных, позиция 10 ждёт уточнения, счёта нет', () => {
    const order = buildScenario('clarification');

    expect(order.processingStatus).toBe('clarification');
    expect(order.paymentStatus).toBe('not_invoiced');
    expect(order.summaryMode).toBe('preliminary');
    expect(order.invoice).toBeNull();
    expect(order.matchedCount).toBe(9);
    expect(order.totalKopecks).toBe(13178600);
    expect(itemsWithStatus(order, 'matched')).toHaveLength(9);
    expect(itemsWithStatus(order, 'clarification')).toHaveLength(1);

    const clarificationItem = order.items.find((item) => item.status === 'clarification');
    expect(clarificationItem?.id).toBe(10);
    expect(clarificationItem?.note).toContain('Подтвердите');
  });

  it.each(['fulfillment', 'completed'] as const)(
    '%s: оплачено, 9 подобранных, позиция 10 исключена, итог не изменился',
    (scenario) => {
      const order = buildScenario(scenario);

      expect(order.processingStatus).toBe(scenario);
      expect(order.paymentStatus).toBe('paid');
      expect(order.summaryMode).toBe('invoiced');
      expect(order.invoice).not.toBeNull();
      expect(order.matchedCount).toBe(9);
      expect(order.totalKopecks).toBe(13178600);
      expect(itemsWithStatus(order, 'excluded')).toHaveLength(1);
      expect(order.items.find((item) => item.status === 'excluded')?.id).toBe(10);
    },
  );

  it('во всех сценариях totalKopecks — сумма только matched-позиций', () => {
    for (const scenario of ALL_SCENARIOS) {
      const order = buildScenario(scenario);

      expect(order.totalKopecks).toBe(sumMatchedItems(order.items));
      expect(order.matchedCount).toBe(countMatchedItems(order.items));
      expect(order.totalCount).toBe(order.items.length);
      expect(order.totalCount).toBe(10);

      for (const item of order.items) {
        if (item.status === 'matched') {
          expect(item.unitPriceKopecks).not.toBeNull();
          expect(item.lineTotalKopecks).toBe(getLineTotal(item));
          expect(item.supplierName).not.toBeNull();
          expect(item.supplierSku).not.toBeNull();
          expect(item.shippingEta).not.toBeNull();
        } else {
          expect(item.unitPriceKopecks).toBeNull();
          expect(item.lineTotalKopecks).toBeNull();
          expect(item.supplierName).toBeNull();
        }
      }
    }
  });

  it('сценарии согласованы по паре «обработка — оплата — счёт»', () => {
    for (const scenario of ALL_SCENARIOS) {
      const order = buildScenario(scenario);

      if (order.paymentStatus === 'paid') {
        expect(['fulfillment', 'completed']).toContain(order.processingStatus);
      } else {
        expect(['received', 'matching', 'clarification', 'offer_ready']).toContain(
          order.processingStatus,
        );
      }

      if (order.paymentStatus === 'not_invoiced') {
        expect(order.invoice).toBeNull();
      } else {
        expect(order.invoice).not.toBeNull();
      }
    }
  });

  it('каждый вызов возвращает новые объекты и не мутирует seed', () => {
    const first = buildScenario('offer_ready');
    const originalName = first.items[0]?.clientName;
    const firstItem = first.items[0];

    first.items[0] = { ...first.items[0]!, clientName: 'Изменено в тесте' };

    const second = buildScenario('offer_ready');
    expect(second.items[0]?.clientName).toBe(originalName);
    expect(firstItem?.clientName).toBe(originalName);
    expect(second.items).not.toBe(first.items);
    expect(second.payer).not.toBe(first.payer);
    expect(second.invoice).not.toBe(first.invoice);

    const seed = createSeedOrder();
    const modified = createSeedOrder();
    modified.items[0]!.clientName = 'Другое имя';
    expect(seed.items[0]?.clientName).toBe(originalName);
    expect(createSeedOrder().items[0]?.clientName).toBe(originalName);
  });

  it('buildAllScenarios возвращает все шесть сценариев', () => {
    const all = buildAllScenarios();

    expect(Object.keys(all).sort()).toEqual([...ALL_SCENARIOS].sort());
    expect(ALL_SCENARIOS).toHaveLength(6);
  });
});
