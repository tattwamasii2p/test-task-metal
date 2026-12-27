<template>
  <span class="money-text">{{ formatted }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { formatKopecks } from '@/domain/money';

const props = defineProps<{
  kopecks: number;
}>();

const formatted = computed(() => formatKopecks(props.kopecks));
</script>
