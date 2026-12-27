<template>
  <q-dialog
    v-model="model"
    position="right"
    transition-show="slide-left"
    transition-hide="slide-right"
    :persistent="busy"
    aria-labelledby="demo-title"
    @show="focusPanel"
  >
    <div ref="panelRef" class="demo-panel" role="document" tabindex="-1" data-testid="demo-panel">
      <header class="demo-panel__head">
        <div>
          <p class="eyebrow eyebrow--inverse">Демонстрация</p>
          <h2 id="demo-title" class="demo-panel__title">Демо-режим</h2>
        </div>
        <button
          type="button"
          class="icon-button icon-button--inverse"
          aria-label="Закрыть демо-режим"
          :disabled="busy"
          @click="model = false"
        >
          <q-icon name="sym_r_close" size="22px" aria-hidden="true" />
        </button>
      </header>

      <p class="demo-panel__lead">
        Переключайте состояния заявки, чтобы увидеть, как меняются статус, действие покупателя, итог
        и счёт. Это локальная демонстрация в вашем браузере.
      </p>

      <p class="demo-panel__source">
        <q-icon name="sym_r_database" size="16px" aria-hidden="true" />
        Исходные учебные данные — сценарий «Предложение готово».
      </p>

      <p v-if="errorMessage" class="demo-panel__error" role="alert">
        <q-icon name="sym_r_warning" size="18px" aria-hidden="true" />
        {{ errorMessage }}
      </p>

      <div class="demo-options" role="group" aria-label="Демо-сценарии">
        <button
          v-for="scenario in SCENARIOS"
          :key="scenario.id"
          type="button"
          class="demo-option"
          :class="{ 'is-active': scenario.id === currentScenario }"
          :aria-pressed="scenario.id === currentScenario"
          :disabled="busy"
          :data-testid="`demo-option-${scenario.id}`"
          @click="$emit('select', scenario.id)"
        >
          <span class="demo-option__radio" aria-hidden="true">
            <q-icon
              :name="
                scenario.id === currentScenario
                  ? 'sym_r_radio_button_checked'
                  : 'sym_r_radio_button_unchecked'
              "
              size="20px"
            />
          </span>
          <span class="demo-option__body">
            <strong>{{ scenario.title }}</strong>
            <span>{{ scenario.description }}</span>
          </span>
        </button>
      </div>

      <footer class="demo-panel__footer">
        <button
          type="button"
          class="btn btn--outline-inverse btn--wide"
          :disabled="busy"
          data-testid="demo-reset"
          @click="$emit('reset')"
        >
          <q-icon name="sym_r_restart_alt" size="18px" aria-hidden="true" />
          Сбросить к исходным данным
        </button>
        <p>Демо-режим не отправляет данные на сервер и не меняет учебные материалы.</p>
      </footer>
    </div>
  </q-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { SCENARIOS } from '@/domain/status';
import type { DemoScenarioId } from '@/types/order';

const model = defineModel<boolean>({ required: true });
const panelRef = ref<HTMLElement | null>(null);

async function focusPanel(): Promise<void> {
  await nextTick();
  panelRef.value?.focus({ preventScroll: true });
}

withDefaults(
  defineProps<{
    currentScenario: DemoScenarioId;
    busy?: boolean;
    errorMessage?: string | null;
  }>(),
  {
    busy: false,
    errorMessage: null,
  },
);

defineEmits<{
  select: [scenario: DemoScenarioId];
  reset: [];
}>();
</script>
