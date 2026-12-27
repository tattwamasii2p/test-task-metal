<template>
  <span
    class="status-chip"
    :class="[`status-chip--${tone}`, `status-chip--${size}`]"
    data-testid="status-chip"
  >
    <q-icon v-if="icon" :name="icon" size="16px" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import type { StatusTone } from '@/types/order';

withDefaults(
  defineProps<{
    label: string;
    tone?: StatusTone;
    icon?: string;
    size?: 'sm' | 'md' | 'lg';
  }>(),
  {
    tone: 'neutral',
    icon: '',
    size: 'md',
  },
);
</script>
