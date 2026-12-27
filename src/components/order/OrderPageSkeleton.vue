<template>
  <div class="order-skeleton" aria-busy="true" aria-live="polite">
    <span class="sr-only">Загружаем заявку…</span>

    <div class="skeleton skeleton--hero">
      <span class="skeleton__line skeleton__line--short"></span>
      <span class="skeleton__line skeleton__line--title"></span>
      <span class="skeleton__line"></span>
      <div class="skeleton__steps">
        <span v-for="index in 5" :key="index" class="skeleton__step"></span>
      </div>
    </div>

    <div class="skeleton-layout">
      <div class="skeleton skeleton--items">
        <span class="skeleton__line skeleton__line--title"></span>
        <span v-for="index in 4" :key="index" class="skeleton__row"></span>
      </div>
      <div class="skeleton skeleton--summary">
        <span class="skeleton__line skeleton__line--short"></span>
        <span class="skeleton__line skeleton__line--title"></span>
        <span class="skeleton__line"></span>
        <span class="skeleton__button"></span>
      </div>
    </div>
  </div>
</template>
