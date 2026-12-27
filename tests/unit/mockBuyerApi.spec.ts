import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_STORAGE_KEY, ORDER_ID } from '@/domain/constants';
import {
  InvalidScenarioError,
  InvalidTransitionError,
  MockBuyerApi,
  OrderNotFoundError,
  type StorageLike,
} from '@/mock/mockBuyerApi';
import { buildScenario } from '@/mock/scenarios';

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('storage disabled');
  }

  setItem(): void {
    throw new Error('storage disabled');
  }

  removeItem(): void {
    throw new Error('storage disabled');
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('MockBuyerApi', () => {
  it('по умолчанию отдаёт offer_ready и проверяет номер заявки', async () => {
    const api = new MockBuyerApi({ latencyMs: 0, storage: null });
    const order = await api.getOrder(ORDER_ID);

    expect(order).toEqual(buildScenario('offer_ready'));
    await expect(api.getOrder('000000')).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it('сохраняет выбранный сценарий в localStorage под версионированным ключом', async () => {
    const storage = new MemoryStorage();
    const api = new MockBuyerApi({ latencyMs: 0, storage });

    const order = await api.setScenario('matching');

    expect(order.scenario).toBe('matching');
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(JSON.stringify({ scenario: 'matching' }));

    const nextApi = new MockBuyerApi({ latencyMs: 0, storage });
    expect((await nextApi.getOrder(ORDER_ID)).scenario).toBe('matching');
  });

  it('читает валидный ?scenario= и сохраняет его', async () => {
    const storage = new MemoryStorage();
    const api = new MockBuyerApi({
      latencyMs: 0,
      storage,
      search: '?scenario=fulfillment',
    });

    expect((await api.getOrder(ORDER_ID)).scenario).toBe('fulfillment');
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(JSON.stringify({ scenario: 'fulfillment' }));
  });

  it('игнорирует невалидный ?scenario= и использует сохранённый или значение по умолчанию', async () => {
    const storage = new MemoryStorage();
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ scenario: 'clarification' }));

    const fromStorage = new MockBuyerApi({
      latencyMs: 0,
      storage,
      search: '?scenario=nope',
    });
    expect((await fromStorage.getOrder(ORDER_ID)).scenario).toBe('clarification');

    const fallback = new MockBuyerApi({
      latencyMs: 0,
      storage: new MemoryStorage(),
      search: '?scenario=nope',
    });
    expect((await fallback.getOrder(ORDER_ID)).scenario).toBe('offer_ready');
  });

  it('сбрасывается на offer_ready при повреждённых данных в localStorage', async () => {
    for (const broken of ['{', 'null', '[]', JSON.stringify({ scenario: 'hacked' }), '42']) {
      const storage = new MemoryStorage();
      storage.setItem(DEMO_STORAGE_KEY, broken);

      const api = new MockBuyerApi({ latencyMs: 0, storage });
      expect((await api.getOrder(ORDER_ID)).scenario).toBe('offer_ready');
    }
  });

  it('работает в памяти, если localStorage выбрасывает ошибки', async () => {
    const api = new MockBuyerApi({
      latencyMs: 0,
      storage: new ThrowingStorage(),
      search: '?scenario=received',
    });

    expect((await api.getOrder(ORDER_ID)).scenario).toBe('received');

    const selected = await api.setScenario('matching');
    expect(selected.scenario).toBe('matching');
    expect((await api.getOrder(ORDER_ID)).scenario).toBe('matching');

    const reset = await api.resetDemo();
    expect(reset.scenario).toBe('offer_ready');
    expect((await api.getOrder(ORDER_ID)).scenario).toBe('offer_ready');
  });

  it('отклоняет неизвестный сценарий в setScenario', async () => {
    const api = new MockBuyerApi({ latencyMs: 0, storage: null });
    // Намеренно передаём некорректное значение как внешние данные.
    await expect(api.setScenario('unknown' as never)).rejects.toBeInstanceOf(InvalidScenarioError);
  });

  it('confirmClarification переводит clarification → offer_ready и сохраняет состояние', async () => {
    const storage = new MemoryStorage();
    const api = new MockBuyerApi({ latencyMs: 0, storage });
    await api.setScenario('clarification');

    const order = await api.confirmClarification(ORDER_ID);

    expect(order.processingStatus).toBe('offer_ready');
    expect(order.paymentStatus).toBe('unpaid');
    expect(order.scenario).toBe('offer_ready');
    expect(order.invoice).not.toBeNull();
    expect(order.items.find((item) => item.id === 10)?.status).toBe('pending');
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(JSON.stringify({ scenario: 'offer_ready' }));
  });

  it('confirmClarification запрещён вне clarification и для чужой заявки', async () => {
    const api = new MockBuyerApi({ latencyMs: 0, storage: null });

    await expect(api.confirmClarification(ORDER_ID)).rejects.toBeInstanceOf(InvalidTransitionError);
    await expect(api.confirmClarification('000000')).rejects.toBeInstanceOf(OrderNotFoundError);
  });

  it('resetDemo возвращает offer_ready и очищает сохранённый сценарий', async () => {
    const storage = new MemoryStorage();
    const api = new MockBuyerApi({ latencyMs: 0, storage });
    await api.setScenario('completed');

    const order = await api.resetDemo();

    expect(order.scenario).toBe('offer_ready');
    expect(order.processingStatus).toBe('offer_ready');
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBeNull();
  });

  it('держит искусственную задержку из latencyMs', async () => {
    vi.useFakeTimers();
    const api = new MockBuyerApi({ latencyMs: 250, storage: null });
    let settled = false;

    const request = api.getOrder(ORDER_ID).then((order) => {
      settled = true;
      return order;
    });

    await vi.advanceTimersByTimeAsync(249);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const order = await request;
    expect(settled).toBe(true);
    expect(order.number).toBe(ORDER_ID);
  });

  it('каждый ответ — новая структура, которую можно безопасно менять', async () => {
    const api = new MockBuyerApi({ latencyMs: 0, storage: null });
    const first = await api.getOrder(ORDER_ID);
    first.items[0]!.clientName = 'Изменено';
    first.payer.name = 'Изменено';

    const second = await api.getOrder(ORDER_ID);
    expect(second.items[0]?.clientName).not.toBe('Изменено');
    expect(second.payer.name).not.toBe('Изменено');
  });
});
