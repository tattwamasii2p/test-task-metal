<template>
  <nav class="processing-stepper" aria-label="Этапы обработки заявки">
    <ol ref="listRef" class="processing-stepper__list">
      <li
        v-for="(step, index) in steps"
        :key="step.status"
        :ref="(el) => setItemRef(el, index)"
        class="processing-stepper__item"
        :class="step.stateClass"
        :aria-current="step.isCurrent ? 'step' : undefined"
      >
        <span class="processing-stepper__marker" aria-hidden="true">
          <q-icon v-if="step.isIcon" :name="step.icon" size="16px" />
          <template v-else>{{ step.number }}</template>
        </span>
        <span class="processing-stepper__text">
          <span class="processing-stepper__label">{{ step.label }}</span>
          <span v-if="step.hint" class="processing-stepper__hint">{{ step.hint }}</span>
        </span>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue';
import { getActiveStepIndex, MAIN_STEPS } from '@/domain/status';
import type { ProcessingStatus } from '@/types/order';

const props = defineProps<{
  current: ProcessingStatus;
}>();

const listRef = ref<HTMLElement | null>(null);
const itemRefs = ref<(HTMLElement | null)[]>([]);

function setItemRef(el: Element | ComponentPublicInstance | null, index: number): void {
  itemRefs.value[index] = el instanceof HTMLElement ? el : null;
}

const activeIndex = computed(() => getActiveStepIndex(props.current));

const steps = computed(() =>
  MAIN_STEPS.map((step, index) => {
    const isCurrent = index === activeIndex.value;
    const isAttention = props.current === 'clarification' && index === activeIndex.value;
    const isDone =
      index < activeIndex.value || (props.current === 'completed' && index === activeIndex.value);

    const isIcon = isDone || isAttention;

    return {
      ...step,
      isCurrent,
      isAttention,
      isDone,
      isIcon,
      number: index + 1,
      icon: isIcon ? (isDone ? 'sym_r_check' : 'sym_r_priority_high') : '',
      hint: isAttention ? 'Нужно уточнение' : '',
      stateClass: {
        'is-current': isCurrent,
        'is-done': isDone,
        'is-attention': isAttention,
        'is-pending': index > activeIndex.value,
      },
    };
  }),
);

watch(
  activeIndex,
  async (index) => {
    await nextTick();

    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 700px)').matches) {
      return;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    itemRefs.value[index]?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  },
  { immediate: true },
);
</script>
