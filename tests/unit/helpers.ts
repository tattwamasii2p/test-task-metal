export function normalizeSpaces(value: string): string {
  return value.replace(/[\u00A0\u202F]/g, ' ');
}

/** Заглушки Quasar-компонентов, чтобы component-тесты не зависели от DOM-плагинов Quasar. */
export const quasarStubs = {
  'q-icon': {
    props: ['name', 'size'],
    template: '<i class="q-icon" :data-icon="name" aria-hidden="true" />',
  },
  'q-spinner': {
    template: '<span class="q-spinner" aria-hidden="true" />',
  },
  'q-dialog': {
    props: ['modelValue'],
    template: '<div v-if="modelValue" class="q-dialog-stub"><slot /></div>',
  },
} as const;
