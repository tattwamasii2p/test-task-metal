<template>
  <section id="items" class="content-card items-section" aria-labelledby="items-heading">
    <div class="section-heading">
      <div class="section-heading__main">
        <p class="eyebrow">Состав заявки</p>
        <h2 id="items-heading" class="section-heading__title">Товарные позиции</h2>
        <p class="section-heading__lead">
          Слева — что запросил покупатель, справа — что предложил поставщик. Цены и суммы указаны
          только для подобранных позиций.
        </p>
      </div>

      <div class="items-summary" aria-label="Итог по позициям">
        <span class="items-summary__value">{{ matchedCount }} / {{ items.length }}</span>
        <span class="items-summary__label">подобрано</span>
      </div>
    </div>

    <ol class="items-list">
      <OrderItemRow v-for="item in items" :key="item.id" :item="item" />
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { OrderItem } from '@/types/order';
import OrderItemRow from './OrderItemRow.vue';

const props = defineProps<{
  items: OrderItem[];
}>();

const matchedCount = computed(() => props.items.filter((item) => item.status === 'matched').length);
</script>
