<template>
  <aside id="summary" class="summary-card" aria-labelledby="summary-title">
    <div class="summary-card__head">
      <div>
        <p class="eyebrow">Итог и счёт</p>
        <h2 id="summary-title" class="summary-card__title">{{ totalHeading }}</h2>
      </div>
      <StatusChip
        :label="paymentMeta.label"
        :tone="paymentMeta.tone"
        :icon="paymentMeta.icon"
        size="sm"
        data-testid="payment-chip"
      />
    </div>

    <p v-if="showTotal" class="summary-card__total">
      <MoneyText :kopecks="order.totalKopecks" data-testid="order-total" />
    </p>
    <p v-else class="summary-card__total summary-card__total--empty" data-testid="order-total">
      Итог ещё не сформирован
    </p>
    <p class="summary-card__caption" data-testid="total-caption">{{ totalCaption }}</p>

    <div class="summary-progress" aria-hidden="true">
      <span
        v-for="segment in progressSegments"
        :key="segment.id"
        class="summary-progress__segment"
        :class="`summary-progress__segment--${segment.kind}`"
      />
    </div>
    <p class="summary-card__count">
      <strong>{{ order.matchedCount }} из {{ order.totalCount }}</strong> позиций подобрано
    </p>

    <div class="summary-card__block">
      <h3 class="summary-card__subtitle">Оплата</h3>
      <p class="summary-card__payment-text">{{ paymentMeta.description }}</p>
    </div>

    <div class="summary-card__invoice">
      <template v-if="order.invoice">
        <div class="invoice-line">
          <span class="invoice-line__label">Счёт</span>
          <span class="invoice-line__value">№&nbsp;{{ order.invoice.number }}</span>
        </div>

        <a
          class="btn btn--primary btn--wide"
          :href="order.invoice.url"
          :download="INVOICE_DOWNLOAD_NAME"
          data-testid="download-invoice"
        >
          <q-icon name="sym_r_download" size="18px" aria-hidden="true" />
          Скачать счёт PDF
        </a>

        <p class="summary-card__fine">
          <q-icon name="sym_r_info" size="15px" aria-hidden="true" />
          Учебный счёт. Не для реальных платежей.
        </p>
      </template>

      <div v-else class="invoice-placeholder">
        <q-icon name="sym_r_receipt_long" size="22px" aria-hidden="true" />
        <p>Счёт появится после формирования предложения.</p>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { INVOICE_DOWNLOAD_NAME } from '@/domain/constants';
import { PAYMENT_META } from '@/domain/status';
import type { Order } from '@/types/order';
import StatusChip from '@/components/ui/StatusChip.vue';
import MoneyText from '@/components/ui/MoneyText.vue';

const props = defineProps<{
  order: Order;
}>();

const showTotal = computed(() => props.order.summaryMode !== 'not_formed');
const paymentMeta = computed(() => PAYMENT_META[props.order.paymentStatus]);

const pendingIds = computed(() =>
  props.order.items
    .filter((item) => item.status === 'pending' || item.status === 'clarification')
    .map((item) => item.id),
);
const excludedIds = computed(() =>
  props.order.items.filter((item) => item.status === 'excluded').map((item) => item.id),
);
const clarificationIds = computed(() =>
  props.order.items.filter((item) => item.status === 'clarification').map((item) => item.id),
);

const totalHeading = computed(() => {
  switch (props.order.summaryMode) {
    case 'not_formed':
      return 'Итог заявки';
    case 'preliminary':
      return 'Предварительная оценка';
    case 'invoiced':
      return pendingIds.value.length > 0 ? 'Итог по подобранным позициям' : 'Итог заказа';
  }
});

const totalCaption = computed(() => {
  const { summaryMode, matchedCount, totalCount } = props.order;

  if (summaryMode === 'not_formed') {
    return 'Сумма появится, когда будут подобраны первые позиции.';
  }

  if (summaryMode === 'preliminary') {
    if (clarificationIds.value.length > 0) {
      return `По ${matchedCount} из ${totalCount} позиций. Счёт появится после уточнения.`;
    }

    return `По ${matchedCount} из ${totalCount} позициям. Это не счёт — предложение ещё формируется.`;
  }

  if (pendingIds.value.length > 0) {
    return `Итог может измениться: позиция ${pendingIds.value.join(', ')} ожидает подбора и не входит в сумму и счёт.`;
  }

  if (excludedIds.value.length > 0) {
    return `Позиция ${excludedIds.value.join(', ')} не включена в заказ и не входит в сумму.`;
  }

  return 'Все позиции включены в итог.';
});

const progressSegments = computed(() =>
  props.order.items.map((item) => {
    let kind: 'matched' | 'attention' | 'excluded' = 'matched';

    if (item.status === 'pending' || item.status === 'clarification') {
      kind = 'attention';
    } else if (item.status === 'excluded') {
      kind = 'excluded';
    }

    return { id: item.id, kind };
  }),
);
</script>
