<template>
  <div class="order-page" :class="{ 'order-page--with-bar': showMobileBar }">
    <a class="skip-link" href="#order-content">Перейти к содержанию заявки</a>

    <OrderHeader :order-number="store.order?.number ?? ORDER_ID" @open-demo="openDemo" />

    <main id="order-content" class="order-main" tabindex="-1">
      <div class="order-container">
        <OrderPageSkeleton v-if="store.loading && !store.order" />

        <section v-else-if="store.error" class="state-card state-card--error" role="alert">
          <span class="state-card__icon" aria-hidden="true">
            <q-icon name="sym_r_error" size="30px" />
          </span>
          <p class="eyebrow">Не удалось открыть заявку</p>
          <h1 class="state-card__title">{{ store.error }}</h1>
          <p class="state-card__text">
            Проверьте номер заявки или вернитесь к учебной заявке №&nbsp;{{ ORDER_ID }}. Все данные
            в прототипе демонстрационные.
          </p>
          <div class="state-card__actions">
            <RouterLink
              class="btn btn--primary"
              :to="{ name: 'order', params: { id: ORDER_ID } }"
              data-testid="error-to-order"
            >
              <q-icon name="sym_r_arrow_back" size="18px" aria-hidden="true" />
              Открыть заявку №&nbsp;{{ ORDER_ID }}
            </RouterLink>
            <button
              v-if="store.loadedOrderId === null && hasTriedLoading"
              type="button"
              class="btn btn--ghost"
              @click="loadCurrentOrder"
            >
              <q-icon name="sym_r_refresh" size="18px" aria-hidden="true" />
              Повторить
            </button>
          </div>
        </section>

        <template v-else-if="store.order">
          <div
            v-if="store.actionError"
            class="alert-banner"
            role="alert"
            data-testid="action-error"
          >
            <q-icon name="sym_r_warning" size="20px" aria-hidden="true" />
            <p>{{ store.actionError }}</p>
            <button
              type="button"
              class="icon-button icon-button--small"
              aria-label="Скрыть сообщение об ошибке"
              @click="store.clearActionError()"
            >
              <q-icon name="sym_r_close" size="18px" aria-hidden="true" />
            </button>
          </div>

          <div class="order-layout">
            <div class="order-layout__hero">
              <StatusHero
                :order="store.order"
                :scenario-title="store.scenarioTitle"
                :busy="store.mutating"
                @confirm-clarification="handleConfirmClarification"
              />
            </div>

            <div class="order-layout__summary">
              <div class="order-sidebar">
                <OrderSummaryCard :order="store.order" />

                <aside class="study-note" aria-label="Об учебных данных">
                  <span class="study-note__icon" aria-hidden="true">
                    <q-icon name="sym_r_school" size="20px" />
                  </span>
                  <div>
                    <h2 class="study-note__title">Учебный прототип</h2>
                    <p>
                      Заявка, реквизиты и счёт демонстрационные. Оплата на странице не проводится,
                      данные не отправляются на сервер.
                    </p>
                  </div>
                </aside>
              </div>
            </div>

            <div class="order-layout__items">
              <OrderItems :items="store.order.items" />
            </div>

            <div class="order-layout__payer">
              <PayerCard :payer="store.order.payer" />
            </div>
          </div>
        </template>
      </div>
    </main>

    <footer class="site-footer">
      <div class="site-footer__inner">
        <div class="site-footer__brand">
          <BrandMark class="site-footer__mark" />
          <span>Кабинет покупателя</span>
        </div>
        <p class="site-footer__note">
          Учебный прототип для демонстрации статусов заявки. Все реквизиты, суммы и документ
          вымышлены и не предназначены для реальных платежей.
        </p>
      </div>
    </footer>

    <MobileInvoiceBar v-if="showMobileBar && store.order" :order="store.order" />

    <DemoScenarioDrawer
      v-model="demoOpen"
      :current-scenario="store.order?.scenario ?? DEFAULT_SCENARIO"
      :busy="store.mutating"
      :error-message="demoOpen ? store.actionError : null"
      @select="handleSelectScenario"
      @reset="handleResetDemo"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { DEFAULT_SCENARIO } from '@/domain/status';
import { ORDER_ID } from '@/domain/constants';
import { useOrderStore } from '@/stores/order';
import type { DemoScenarioId } from '@/types/order';
import BrandMark from '@/components/ui/BrandMark.vue';
import OrderHeader from '@/components/order/OrderHeader.vue';
import StatusHero from '@/components/order/StatusHero.vue';
import OrderSummaryCard from '@/components/order/OrderSummaryCard.vue';
import OrderItems from '@/components/order/OrderItems.vue';
import PayerCard from '@/components/order/PayerCard.vue';
import OrderPageSkeleton from '@/components/order/OrderPageSkeleton.vue';
import DemoScenarioDrawer from '@/components/order/DemoScenarioDrawer.vue';
import MobileInvoiceBar from '@/components/order/MobileInvoiceBar.vue';

const route = useRoute();
const store = useOrderStore();

const demoOpen = ref(false);
const hasTriedLoading = ref(false);

const currentOrderId = computed(() => String(route.params.id ?? ORDER_ID));
const showMobileBar = computed(
  () =>
    store.order !== null && store.order.invoice !== null && store.order.paymentStatus !== 'paid',
);

async function loadCurrentOrder(): Promise<void> {
  hasTriedLoading.value = true;
  await store.loadOrder(currentOrderId.value);
}

watch(currentOrderId, () => {
  demoOpen.value = false;
  void loadCurrentOrder();
});

onMounted(() => {
  if (store.order === null || store.loadedOrderId !== currentOrderId.value) {
    void loadCurrentOrder();
  } else {
    hasTriedLoading.value = true;
  }
});

onBeforeUnmount(() => {
  store.clearActionError();
});

function openDemo(): void {
  store.clearActionError();
  demoOpen.value = true;
}

async function handleSelectScenario(scenario: DemoScenarioId): Promise<void> {
  const applied = await store.selectScenario(scenario);

  if (applied) {
    demoOpen.value = false;
  }
}

async function handleResetDemo(): Promise<void> {
  const applied = await store.resetDemo();

  if (applied) {
    demoOpen.value = false;
  }
}

async function handleConfirmClarification(): Promise<void> {
  await store.confirmClarification();
}
</script>
