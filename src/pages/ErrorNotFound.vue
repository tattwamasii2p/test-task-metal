<template>
  <main class="error-page">
    <div class="error-card">
      <BrandMark class="error-card__mark" />

      <p class="eyebrow">Ошибка 404</p>
      <h1 class="error-card__title">Страница не найдена</h1>
      <p class="error-card__text">
        Возможно, ссылка устарела или содержит опечатку. Заявка №&nbsp;{{ ORDER_ID }} доступна по
        прямой ссылке без входа в аккаунт.
      </p>

      <RouterLink
        class="btn btn--primary"
        :to="{ name: 'order', params: { id: ORDER_ID } }"
        data-testid="not-found-to-order"
      >
        <q-icon name="sym_r_arrow_back" size="18px" aria-hidden="true" />
        Открыть заявку №&nbsp;{{ ORDER_ID }}
      </RouterLink>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ORDER_ID } from '@/domain/constants';
import BrandMark from '@/components/ui/BrandMark.vue';
</script>
