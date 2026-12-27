import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { DEFAULT_SCENARIO, SCENARIO_META } from '@/domain/status';
import { buyerApi } from '@/services/api';
import type { DemoScenarioId, Order } from '@/types/order';

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function syncScenarioToUrl(scenario: DemoScenarioId): void {
  if (typeof window === 'undefined') {
    return;
  }

  const url = new URL(window.location.href);

  if (scenario === DEFAULT_SCENARIO) {
    url.searchParams.delete('scenario');
  } else {
    url.searchParams.set('scenario', scenario);
  }

  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export const useOrderStore = defineStore('order', () => {
  const order = ref<Order | null>(null);
  const loading = ref(false);
  const mutating = ref(false);
  const error = ref<string | null>(null);
  const actionError = ref<string | null>(null);
  const loadedOrderId = ref<string | null>(null);

  const hasInvoice = computed(
    () => order.value?.invoice !== null && order.value?.invoice !== undefined,
  );

  const isNonDefaultScenario = computed(
    () => order.value !== null && order.value.scenario !== DEFAULT_SCENARIO,
  );

  const scenarioTitle = computed(() =>
    order.value ? SCENARIO_META[order.value.scenario].title : '',
  );

  async function loadOrder(orderId: string): Promise<void> {
    loading.value = true;
    error.value = null;
    actionError.value = null;
    order.value = null;
    loadedOrderId.value = null;

    try {
      order.value = await buyerApi.getOrder(orderId);
      loadedOrderId.value = orderId;
    } catch (cause) {
      error.value = getErrorMessage(cause, 'Не удалось загрузить заявку');
    } finally {
      loading.value = false;
    }
  }

  async function selectScenario(scenario: DemoScenarioId): Promise<boolean> {
    if (mutating.value) {
      return false;
    }

    mutating.value = true;
    actionError.value = null;

    try {
      const nextOrder = await buyerApi.setScenario(scenario);
      order.value = nextOrder;
      loadedOrderId.value = nextOrder.number;
      syncScenarioToUrl(nextOrder.scenario);
      return true;
    } catch (cause) {
      actionError.value = getErrorMessage(cause, 'Не удалось переключить демо-сценарий');
      return false;
    } finally {
      mutating.value = false;
    }
  }

  async function confirmClarification(): Promise<boolean> {
    if (mutating.value || loadedOrderId.value === null) {
      return false;
    }

    mutating.value = true;
    actionError.value = null;

    try {
      const nextOrder = await buyerApi.confirmClarification(loadedOrderId.value);
      order.value = nextOrder;
      syncScenarioToUrl(nextOrder.scenario);
      return true;
    } catch (cause) {
      actionError.value = getErrorMessage(cause, 'Не удалось подтвердить уточнение');
      return false;
    } finally {
      mutating.value = false;
    }
  }

  async function resetDemo(): Promise<boolean> {
    if (mutating.value) {
      return false;
    }

    mutating.value = true;
    actionError.value = null;

    try {
      const nextOrder = await buyerApi.resetDemo();
      order.value = nextOrder;
      loadedOrderId.value = nextOrder.number;
      syncScenarioToUrl(DEFAULT_SCENARIO);
      return true;
    } catch (cause) {
      actionError.value = getErrorMessage(cause, 'Не удалось сбросить демо-режим');
      return false;
    } finally {
      mutating.value = false;
    }
  }

  function clearActionError(): void {
    actionError.value = null;
  }

  return {
    order,
    loading,
    mutating,
    error,
    actionError,
    loadedOrderId,
    hasInvoice,
    isNonDefaultScenario,
    scenarioTitle,
    loadOrder,
    selectScenario,
    confirmClarification,
    resetDemo,
    clearActionError,
  };
});
