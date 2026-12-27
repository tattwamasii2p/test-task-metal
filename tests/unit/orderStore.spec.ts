import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ORDER_ID } from '@/domain/constants';
import { buildScenario } from '@/mock/scenarios';
import { useOrderStore } from '@/stores/order';

const apiMock = vi.hoisted(() => ({
  getOrder: vi.fn(),
  setScenario: vi.fn(),
  confirmClarification: vi.fn(),
  resetDemo: vi.fn(),
}));

vi.mock('@/services/api', () => ({
  buyerApi: apiMock,
}));

describe('useOrderStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.history.replaceState(null, '', `/orders/${ORDER_ID}`);
    apiMock.getOrder.mockResolvedValue(buildScenario('offer_ready'));
    apiMock.setScenario.mockImplementation((scenario) => Promise.resolve(buildScenario(scenario)));
    apiMock.confirmClarification.mockResolvedValue(buildScenario('offer_ready'));
    apiMock.resetDemo.mockResolvedValue(buildScenario('offer_ready'));
  });

  it('загружает заявку и сбрасывает состояние ошибки', async () => {
    const store = useOrderStore();
    expect(store.loading).toBe(false);

    await store.loadOrder(ORDER_ID);

    expect(apiMock.getOrder).toHaveBeenCalledWith(ORDER_ID);
    expect(store.order?.number).toBe(ORDER_ID);
    expect(store.loadedOrderId).toBe(ORDER_ID);
    expect(store.loading).toBe(false);
    expect(store.error).toBeNull();
    expect(store.hasInvoice).toBe(true);
    expect(store.scenarioTitle).toBe('Предложение готово');
  });

  it('показывает ошибку загрузки', async () => {
    apiMock.getOrder.mockRejectedValueOnce(new Error('Заявка №000000 не найдена'));
    const store = useOrderStore();

    await store.loadOrder('000000');

    expect(store.order).toBeNull();
    expect(store.error).toBe('Заявка №000000 не найдена');
    expect(store.loading).toBe(false);
  });

  it('переключает сценарий, синхронизирует URL и сбрасывает query для offer_ready', async () => {
    const store = useOrderStore();
    await store.loadOrder(ORDER_ID);

    await store.selectScenario('clarification');

    expect(store.order?.scenario).toBe('clarification');
    expect(window.location.search).toBe('?scenario=clarification');
    expect(store.isNonDefaultScenario).toBe(true);
    expect(store.hasInvoice).toBe(false);

    await store.selectScenario('offer_ready');

    expect(store.order?.scenario).toBe('offer_ready');
    expect(window.location.search).toBe('');
    expect(store.isNonDefaultScenario).toBe(false);
  });

  it('фиксирует ошибку действия при неудачной смене сценария', async () => {
    apiMock.setScenario.mockRejectedValueOnce(new Error('Сбой переключения'));
    const store = useOrderStore();
    await store.loadOrder(ORDER_ID);

    const applied = await store.selectScenario('matching');

    expect(applied).toBe(false);
    expect(store.actionError).toBe('Сбой переключения');
    expect(store.order?.scenario).toBe('offer_ready');
    expect(store.mutating).toBe(false);

    store.clearActionError();
    expect(store.actionError).toBeNull();
  });

  it('подтверждает уточнение и обновляет заявку', async () => {
    apiMock.getOrder.mockResolvedValueOnce(buildScenario('clarification'));
    const store = useOrderStore();
    await store.loadOrder(ORDER_ID);

    apiMock.confirmClarification.mockResolvedValueOnce(buildScenario('offer_ready'));
    const applied = await store.confirmClarification();

    expect(applied).toBe(true);
    expect(apiMock.confirmClarification).toHaveBeenCalledWith(ORDER_ID);
    expect(store.order?.processingStatus).toBe('offer_ready');
    expect(store.hasInvoice).toBe(true);
  });

  it('не подтверждает уточнение до загрузки заявки', async () => {
    const store = useOrderStore();
    const applied = await store.confirmClarification();

    expect(applied).toBe(false);
    expect(apiMock.confirmClarification).not.toHaveBeenCalled();
  });

  it('сбрасывает демо-режим', async () => {
    apiMock.getOrder.mockResolvedValueOnce(buildScenario('completed'));
    const store = useOrderStore();
    await store.loadOrder(ORDER_ID);

    const applied = await store.resetDemo();

    expect(applied).toBe(true);
    expect(store.order?.scenario).toBe('offer_ready');
    expect(window.location.search).toBe('');
  });
});
