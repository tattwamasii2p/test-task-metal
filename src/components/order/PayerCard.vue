<template>
  <section class="content-card payer-card" aria-labelledby="payer-heading" data-testid="payer-card">
    <div class="section-heading section-heading--compact">
      <div>
        <p class="eyebrow">Реквизиты</p>
        <h2 id="payer-heading" class="section-heading__title">Плательщик</h2>
      </div>
      <span class="training-pill">
        <q-icon name="sym_r_school" size="16px" aria-hidden="true" />
        Учебные данные
      </span>
    </div>

    <dl class="payer-grid">
      <div class="payer-field payer-field--wide">
        <dt>Покупатель и плательщик</dt>
        <dd>{{ payer.name }}</dd>
      </div>
      <div class="payer-field">
        <dt>ИНН</dt>
        <dd class="mono-value">{{ payer.inn }}</dd>
      </div>
      <div class="payer-field">
        <dt>КПП</dt>
        <dd class="mono-value">{{ payer.kpp }}</dd>
      </div>
      <div class="payer-field payer-field--wide">
        <dt>Адрес</dt>
        <dd>{{ payer.address }}</dd>
      </div>
      <div class="payer-field payer-field--wide">
        <dt>Email</dt>
        <dd>
          <a class="text-link" :href="`mailto:${payer.email}`">{{ payer.email }}</a>
        </dd>
      </div>
    </dl>

    <p class="payer-note">
      <q-icon name="sym_r_info" size="17px" aria-hidden="true" />
      <span>{{ payer.note }}</span>
    </p>
  </section>
</template>

<script setup lang="ts">
import type { Payer } from '@/types/order';

defineProps<{
  payer: Payer;
}>();
</script>
