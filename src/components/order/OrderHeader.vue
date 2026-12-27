<template>
  <header class="site-header">
    <div class="site-header__inner">
      <RouterLink
        class="brand"
        :to="{ name: 'order', params: { id: ORDER_ID } }"
        aria-label="Кабинет покупателя — открыть заявку 853933"
      >
        <BrandMark class="brand__mark" />
        <span class="brand__text">
          <span class="brand__title">Кабинет</span>
          <span class="brand__subtitle">покупателя</span>
        </span>
      </RouterLink>

      <div class="site-header__actions">
        <span class="order-ref">
          <span class="order-ref__label">Заявка</span>
          <strong>№&nbsp;{{ orderNumber }}</strong>
        </span>

        <button
          type="button"
          class="demo-button"
          aria-haspopup="dialog"
          aria-label="Открыть демо-режим"
          data-testid="open-demo"
          @click="$emit('open-demo')"
        >
          <q-icon name="sym_r_science" size="18px" aria-hidden="true" />
          <span>Демо-режим</span>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ORDER_ID } from '@/domain/constants';
import BrandMark from '@/components/ui/BrandMark.vue';

defineProps<{
  orderNumber: string;
}>();

defineEmits<{
  'open-demo': [];
}>();
</script>
