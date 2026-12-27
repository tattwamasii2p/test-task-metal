import { countMatchedItems, sumMatchedItems } from '@/domain/money';
import type { DemoScenarioId, ItemStatus, Order, OrderItem } from '@/types/order';
import { cloneInvoice, createSeedOrder } from './data/seed';

const CLARIFICATION_NOTE = 'Подтвердите, что для позиции нужно рассматривать аналог.';
const EXCLUDED_NOTE = 'Не включена в заказ: аналог не подобран.';

/** Превращает позицию в такую, по которой ещё нет предложения поставщика. */
function withoutOffer(item: OrderItem, status: ItemStatus, note: string | null = null): OrderItem {
  return {
    ...item,
    supplierName: null,
    supplierSku: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
    shippingEta: null,
    status,
    note,
  };
}

function withComputedSummary(
  base: Order,
  scenario: DemoScenarioId,
  items: OrderItem[],
  overrides: Pick<Order, 'processingStatus' | 'paymentStatus' | 'summaryMode' | 'invoice'>,
): Order {
  return {
    ...base,
    processingStatus: overrides.processingStatus,
    paymentStatus: overrides.paymentStatus,
    summaryMode: overrides.summaryMode,
    invoice: overrides.invoice,
    items,
    totalKopecks: sumMatchedItems(items),
    matchedCount: countMatchedItems(items),
    totalCount: items.length,
    scenario,
  };
}

/**
 * Строит согласованный демо-сценарий поверх исходных данных.
 * Каждый вызов возвращает новые объекты; seed не мутируется.
 */
export function buildScenario(scenario: DemoScenarioId): Order {
  const base = createSeedOrder();
  const seedItems = base.items;
  const lastIndex = seedItems.length - 1;

  switch (scenario) {
    case 'received': {
      const items = seedItems.map((item) => withoutOffer(item, 'pending'));
      return withComputedSummary(base, scenario, items, {
        processingStatus: 'received',
        paymentStatus: 'not_invoiced',
        summaryMode: 'not_formed',
        invoice: null,
      });
    }

    case 'matching': {
      const items = seedItems.map((item, index) =>
        index < 6 ? item : withoutOffer(item, 'pending'),
      );
      return withComputedSummary(base, scenario, items, {
        processingStatus: 'matching',
        paymentStatus: 'not_invoiced',
        summaryMode: 'preliminary',
        invoice: null,
      });
    }

    case 'clarification': {
      const items = seedItems.map((item, index) =>
        index === lastIndex ? withoutOffer(item, 'clarification', CLARIFICATION_NOTE) : item,
      );
      return withComputedSummary(base, scenario, items, {
        processingStatus: 'clarification',
        paymentStatus: 'not_invoiced',
        summaryMode: 'preliminary',
        invoice: null,
      });
    }

    case 'offer_ready': {
      return withComputedSummary(base, scenario, seedItems, {
        processingStatus: 'offer_ready',
        paymentStatus: 'unpaid',
        summaryMode: 'invoiced',
        invoice: cloneInvoice(),
      });
    }

    case 'fulfillment': {
      const items = seedItems.map((item, index) =>
        index === lastIndex ? withoutOffer(item, 'excluded', EXCLUDED_NOTE) : item,
      );
      return withComputedSummary(base, scenario, items, {
        processingStatus: 'fulfillment',
        paymentStatus: 'paid',
        summaryMode: 'invoiced',
        invoice: cloneInvoice(),
      });
    }

    case 'completed': {
      const items = seedItems.map((item, index) =>
        index === lastIndex ? withoutOffer(item, 'excluded', EXCLUDED_NOTE) : item,
      );
      return withComputedSummary(base, scenario, items, {
        processingStatus: 'completed',
        paymentStatus: 'paid',
        summaryMode: 'invoiced',
        invoice: cloneInvoice(),
      });
    }
  }
}

export function buildAllScenarios(): Record<DemoScenarioId, Order> {
  return {
    received: buildScenario('received'),
    matching: buildScenario('matching'),
    clarification: buildScenario('clarification'),
    offer_ready: buildScenario('offer_ready'),
    fulfillment: buildScenario('fulfillment'),
    completed: buildScenario('completed'),
  };
}
