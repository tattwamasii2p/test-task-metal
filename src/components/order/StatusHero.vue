<template>
  <section class="status-hero" aria-labelledby="status-heading">
    <div class="status-hero__head">
      <div class="status-hero__intro">
        <p class="hero-reference">
          <span class="eyebrow">Заявка №&nbsp;{{ order.number }}</span>
          <span class="demo-marker" data-testid="demo-marker">
            <span class="demo-marker__dot" aria-hidden="true"></span>
            Демо-режим · {{ scenarioTitle }}
          </span>
        </p>
        <h1 id="status-heading" class="status-hero__title">
          <span
            class="status-hero__icon"
            :class="`status-hero__icon--${meta.tone}`"
            aria-hidden="true"
          >
            <q-icon :name="meta.icon" size="26px" />
          </span>
          <span>{{ meta.label }}</span>
        </h1>
        <p class="status-hero__lead">{{ meta.description }}</p>
      </div>

      <div class="status-hero__stage" aria-label="Этап обработки">
        <span class="status-hero__stage-label">Этап</span>
        <strong class="status-hero__stage-value"
          >{{ activeStepIndex + 1 }} из {{ totalSteps }}</strong
        >
      </div>
    </div>

    <ProcessingStepper :current="order.processingStatus" />

    <div class="status-hero__next">
      <span class="status-hero__next-icon" aria-hidden="true">
        <q-icon name="sym_r_arrow_forward" size="18px" />
      </span>
      <p><strong>Что дальше:</strong> {{ meta.nextStep }}</p>
    </div>

    <div
      v-if="showAction"
      class="action-card"
      :class="`action-card--${order.processingStatus}`"
      data-testid="action-card"
    >
      <div class="action-card__body">
        <p class="action-card__kicker">
          <q-icon name="sym_r_notification_important" size="18px" aria-hidden="true" />
          Требуется ваше действие
        </p>
        <h2 class="action-card__title">{{ actionTitle }}</h2>
        <p class="action-card__text">{{ actionText }}</p>
      </div>

      <div class="action-card__buttons">
        <button
          v-if="order.processingStatus === 'clarification'"
          type="button"
          class="btn btn--attention"
          :disabled="busy"
          data-testid="confirm-clarification"
          @click="$emit('confirm-clarification')"
        >
          <q-spinner v-if="busy" size="18px" aria-hidden="true" />
          <q-icon v-else name="sym_r_check" size="18px" aria-hidden="true" />
          <span>{{ busy ? 'Применяем…' : 'Подтвердить аналог' }}</span>
        </button>

        <a
          v-else-if="order.invoice"
          class="btn btn--primary"
          :href="order.invoice.url"
          :download="INVOICE_DOWNLOAD_NAME"
          data-testid="download-invoice-hero"
        >
          <q-icon name="sym_r_download" size="18px" aria-hidden="true" />
          Скачать счёт PDF
        </a>
      </div>
    </div>

    <p class="sr-only" aria-live="polite" aria-atomic="true">{{ liveMessage }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { INVOICE_DOWNLOAD_NAME } from '@/domain/constants';
import { getActiveStepIndex, MAIN_STEPS, PROCESSING_META } from '@/domain/status';
import type { Order } from '@/types/order';
import ProcessingStepper from './ProcessingStepper.vue';

const props = withDefaults(
  defineProps<{
    order: Order;
    scenarioTitle: string;
    busy?: boolean;
  }>(),
  {
    busy: false,
  },
);

defineEmits<{
  'confirm-clarification': [];
}>();

const totalSteps = MAIN_STEPS.length;
const activeStepIndex = computed(() => getActiveStepIndex(props.order.processingStatus));
const meta = computed(() => PROCESSING_META[props.order.processingStatus]);

const clarificationItem = computed(
  () => props.order.items.find((item) => item.status === 'clarification') ?? null,
);

const showAction = computed(() => {
  if (!meta.value.actionRequired) {
    return false;
  }

  return props.order.processingStatus === 'clarification' || props.order.invoice !== null;
});

const actionTitle = computed(() => {
  if (props.order.processingStatus === 'clarification') {
    const position = clarificationItem.value?.id ?? 10;
    return `Подтвердите аналог по позиции ${position}`;
  }

  return 'Проверьте предложение и скачайте счёт';
});

const actionText = computed(() => {
  if (props.order.processingStatus === 'clarification') {
    const item = clarificationItem.value;
    const itemLabel = item ? `«${item.clientName}»` : 'из заявки';
    return `Речь о позиции ${itemLabel}. Подтвердите, что для неё нужно рассматривать аналог. В демо-режиме ответ применяется сразу.`;
  }

  return 'Счёт сформирован на подобранные позиции. Проверьте состав заявки и скачайте PDF для оплаты — итог может измениться после подбора оставшейся позиции.';
});

const liveMessage = computed(() => `Статус заявки: ${meta.value.label}. ${meta.value.nextStep}`);
</script>
