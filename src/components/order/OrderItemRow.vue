<template>
  <li
    class="item-card"
    :class="`item-card--${item.status}`"
    :aria-labelledby="`item-heading-${item.id}`"
    :data-item-id="item.id"
    :data-item-status="item.status"
  >
    <div class="item-card__head">
      <span class="item-card__number">Позиция {{ formatPosition(item.id) }}</span>
      <StatusChip :label="meta.label" :tone="meta.tone" :icon="meta.icon" size="sm" />
    </div>

    <div class="item-card__body">
      <div class="item-card__names">
        <div class="item-card__name-block">
          <p class="item-card__label">В заявке</p>
          <h3 :id="`item-heading-${item.id}`" class="item-card__client-name">
            {{ item.clientName }}
          </h3>
          <p class="item-card__requested">
            Запрошено: {{ formatQuantity(item.quantity) }}&nbsp;{{ item.unit }}
          </p>
        </div>

        <div class="item-card__connector" aria-hidden="true">
          <q-icon name="sym_r_arrow_forward" size="20px" />
        </div>

        <div v-if="isMatched" class="item-card__name-block item-card__name-block--supplier">
          <p class="item-card__label">Предложение поставщика</p>
          <p class="item-card__supplier-name">{{ item.supplierName }}</p>
          <p v-if="item.supplierSku" class="item-card__sku">
            Артикул&nbsp;<span class="mono-value">{{ item.supplierSku }}</span>
          </p>
        </div>

        <div v-else class="item-card__name-block item-card__name-block--empty">
          <p class="item-card__label">Предложение поставщика</p>
          <p class="item-card__empty-title">{{ emptyTitle }}</p>
          <p class="item-card__empty-note">{{ emptyNote }}</p>
        </div>
      </div>

      <dl class="item-card__metrics">
        <div class="item-metric">
          <dt>Количество</dt>
          <dd>{{ formatQuantity(item.quantity) }}&nbsp;{{ item.unit }}</dd>
        </div>
        <div class="item-metric">
          <dt>Цена за ед.</dt>
          <dd class="mono-value">
            <MoneyText
              v-if="item.unitPriceKopecks !== null"
              :kopecks="item.unitPriceKopecks"
              :data-testid="`item-unit-price-${item.id}`"
            />
            <span v-else aria-hidden="true">—</span>
            <span v-if="!isMatched" class="sr-only"> — {{ missingValueHint }}</span>
          </dd>
        </div>
        <div class="item-metric item-metric--total">
          <dt>Сумма</dt>
          <dd class="mono-value">
            <MoneyText
              v-if="item.lineTotalKopecks !== null"
              :kopecks="item.lineTotalKopecks"
              :data-testid="`item-line-total-${item.id}`"
            />
            <span v-else aria-hidden="true">—</span>
            <span v-if="!isMatched" class="sr-only"> — {{ missingValueHint }}</span>
          </dd>
        </div>
        <div class="item-metric item-metric--eta">
          <dt>Срок отгрузки</dt>
          <dd>
            {{ shippingText }}
            <span v-if="!isMatched" class="sr-only"> — {{ missingValueHint }}</span>
          </dd>
        </div>
      </dl>
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { formatQuantity } from '@/domain/money';
import { ITEM_STATUS_META } from '@/domain/status';
import type { OrderItem } from '@/types/order';
import StatusChip from '@/components/ui/StatusChip.vue';
import MoneyText from '@/components/ui/MoneyText.vue';

const props = defineProps<{
  item: OrderItem;
}>();

const meta = computed(() => ITEM_STATUS_META[props.item.status]);
const isMatched = computed(() => props.item.status === 'matched');

function formatPosition(id: number): string {
  return String(id).padStart(2, '0');
}

const shippingText = computed(() =>
  isMatched.value && props.item.shippingEta ? props.item.shippingEta : '—',
);

const missingValueHint = computed(() =>
  props.item.status === 'excluded'
    ? 'позиция не включена в заказ'
    : 'значение появится после подбора',
);

const emptyTitle = computed(() => {
  switch (props.item.status) {
    case 'clarification':
      return 'Нужно подтверждение покупателя';
    case 'excluded':
      return 'Аналог не подобран';
    case 'pending':
    case 'matched':
      return 'Подбираем товар у поставщика';
  }
});

const emptyNote = computed(() => {
  const note = props.item.note;

  if (props.item.status === 'clarification') {
    return `${note ?? 'Подтвердите, что для позиции нужно рассматривать аналог.'} Позиция пока не входит в итог и счёт.`;
  }

  if (props.item.status === 'excluded') {
    return note ?? 'Позиция не включена в заказ: аналог не подобран.';
  }

  return 'Цена, сумма и срок появятся после подбора. Позиция не входит в итог и счёт.';
});
</script>
