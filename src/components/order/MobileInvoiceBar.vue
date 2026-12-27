<template>
  <div class="mobile-invoice-bar" role="region" aria-label="Итог и скачивание счёта">
    <div class="mobile-invoice-bar__amount">
      <span>{{ amountLabel }}</span>
      <strong><MoneyText :kopecks="order.totalKopecks" /></strong>
    </div>

    <a
      v-if="order.invoice"
      class="btn btn--primary mobile-invoice-bar__button"
      :href="order.invoice.url"
      :download="INVOICE_DOWNLOAD_NAME"
      data-testid="download-invoice-mobile"
    >
      <q-icon name="sym_r_download" size="18px" aria-hidden="true" />
      Скачать счёт PDF
    </a>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { INVOICE_DOWNLOAD_NAME } from '@/domain/constants';
import type { Order } from '@/types/order';
import MoneyText from '@/components/ui/MoneyText.vue';

const props = defineProps<{
  order: Order;
}>();

const amountLabel = computed(() =>
  props.order.items.some((item) => item.status === 'pending')
    ? 'Итог по подобранным'
    : 'Итог заказа',
);
</script>
