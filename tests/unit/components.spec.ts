import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { buildScenario } from '@/mock/scenarios';
import { normalizeSpaces, quasarStubs } from './helpers';
import StatusHero from '@/components/order/StatusHero.vue';
import ProcessingStepper from '@/components/order/ProcessingStepper.vue';
import OrderSummaryCard from '@/components/order/OrderSummaryCard.vue';
import OrderItems from '@/components/order/OrderItems.vue';
import PayerCard from '@/components/order/PayerCard.vue';
import DemoScenarioDrawer from '@/components/order/DemoScenarioDrawer.vue';
import StatusChip from '@/components/ui/StatusChip.vue';

function mountStatusHero(scenario: Parameters<typeof buildScenario>[0], busy = false) {
  const order = buildScenario(scenario);

  return mount(StatusHero, {
    props: {
      order,
      scenarioTitle: 'Сценарий',
      busy,
    },
    global: { stubs: { ...quasarStubs } },
  });
}

describe('StatusHero', () => {
  it('в offer_ready показывает статус, счёт и не предлагает оплату', () => {
    const wrapper = mountStatusHero('offer_ready');
    const download = wrapper.get('[data-testid="download-invoice-hero"]');

    expect(wrapper.findAll('h1')).toHaveLength(1);
    expect(wrapper.get('h1').text()).toContain('Предложение готово');
    expect(wrapper.get('[data-testid="demo-marker"]').text()).toContain('Демо-режим');
    expect(download.attributes('href')).toBe('/materials/invoice-demo.pdf');
    expect(download.attributes('download')).toBe('invoice-DEMO-853933.pdf');
    expect(wrapper.text()).toContain('Требуется ваше действие');
    expect(wrapper.find('[data-testid="confirm-clarification"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Оплатить');
  });

  it('в received не показывает блок действия и кнопку счёта', () => {
    const wrapper = mountStatusHero('received');

    expect(wrapper.get('h1').text()).toContain('Заявка получена');
    expect(wrapper.find('[data-testid="action-card"]').exists()).toBe(false);
    expect(wrapper.find('a[download]').exists()).toBe(false);
  });

  it('в clarification показывает действие подтверждения и эмитит событие', async () => {
    const wrapper = mountStatusHero('clarification');
    const button = wrapper.get('[data-testid="confirm-clarification"]');

    expect(wrapper.get('h1').text()).toContain('Нужно уточнение');
    expect(wrapper.text()).toContain('Тройник DN160/110 45°');
    expect(wrapper.find('a[download]').exists()).toBe(false);

    await button.trigger('click');
    expect(wrapper.emitted('confirm-clarification')).toHaveLength(1);
  });

  it('в clarification блокирует кнопку во время применения', () => {
    const wrapper = mountStatusHero('clarification', true);
    const button = wrapper.get('[data-testid="confirm-clarification"]');

    expect(button.attributes('disabled')).toBeDefined();
    expect(button.text()).toContain('Применяем');
  });

  it('в fulfillment не требует действия, хотя счёт остаётся доступен', () => {
    const wrapper = mountStatusHero('fulfillment');

    expect(wrapper.get('h1').text()).toContain('Заказ в работе');
    expect(wrapper.find('[data-testid="action-card"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="download-invoice-hero"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Оплата получена');
  });

  it('объявляет статус через aria-live', () => {
    const wrapper = mountStatusHero('completed');

    expect(wrapper.get('[aria-live="polite"]').text()).toContain('Заявка закрыта');
  });
});

describe('ProcessingStepper', () => {
  it('отмечает текущий этап aria-current="step" и пройденные этапы', () => {
    const wrapper = mount(ProcessingStepper, {
      props: { current: 'offer_ready' },
      global: { stubs: { ...quasarStubs } },
    });

    const current = wrapper.findAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.text()).toContain('Предложение готово');
    expect(wrapper.findAll('.is-done')).toHaveLength(2);
    expect(wrapper.findAll('.processing-stepper__item')).toHaveLength(5);
  });

  it('для clarification подсвечивает этап подбора как требующий внимания', () => {
    const wrapper = mount(ProcessingStepper, {
      props: { current: 'clarification' },
      global: { stubs: { ...quasarStubs } },
    });

    const current = wrapper.get('[aria-current="step"]');
    expect(current.text()).toContain('Подбираем товары');
    expect(current.text()).toContain('Нужно уточнение');
    expect(current.classes()).toContain('is-attention');
  });
});

describe('OrderSummaryCard', () => {
  function mountSummary(scenario: Parameters<typeof buildScenario>[0]) {
    return mount(OrderSummaryCard, {
      props: { order: buildScenario(scenario) },
      global: { stubs: { ...quasarStubs } },
    });
  }

  it('offer_ready: итог 131 786,00 ₽, оплата не проведена, счёт доступен', () => {
    const wrapper = mountSummary('offer_ready');

    expect(normalizeSpaces(wrapper.get('[data-testid="order-total"]').text())).toBe('131 786,00 ₽');
    expect(wrapper.get('[data-testid="payment-chip"]').text()).toContain('Счёт не оплачен');
    expect(wrapper.text()).toContain('9 из 10');
    expect(wrapper.text()).toContain('позиция 10 ожидает подбора');
    expect(wrapper.text()).toContain('Не для реальных платежей');

    const download = wrapper.get('[data-testid="download-invoice"]');
    expect(download.attributes('href')).toBe('/materials/invoice-demo.pdf');
    expect(download.attributes('download')).toBe('invoice-DEMO-853933.pdf');
  });

  it('received: вместо нуля показывает «Итог ещё не сформирован»', () => {
    const wrapper = mountSummary('received');

    expect(wrapper.get('[data-testid="order-total"]').text()).toBe('Итог ещё не сформирован');
    expect(wrapper.text()).not.toContain('0,00');
    expect(wrapper.get('[data-testid="payment-chip"]').text()).toContain('Счёт ещё не выставлен');
    expect(wrapper.find('[data-testid="download-invoice"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Счёт появится после формирования предложения');
  });

  it('matching: показывает предварительную оценку без счёта', () => {
    const wrapper = mountSummary('matching');

    expect(wrapper.text()).toContain('Предварительная оценка');
    expect(normalizeSpaces(wrapper.get('[data-testid="order-total"]').text())).toBe('64 324,00 ₽');
    expect(wrapper.text()).toContain('Это не счёт');
    expect(wrapper.find('[data-testid="download-invoice"]').exists()).toBe(false);
  });

  it('clarification: показывает сумму подобранных, но счёт ещё не выставлен', () => {
    const wrapper = mountSummary('clarification');

    expect(normalizeSpaces(wrapper.get('[data-testid="order-total"]').text())).toBe('131 786,00 ₽');
    expect(wrapper.text()).toContain('Счёт появится после уточнения');
    expect(wrapper.get('[data-testid="payment-chip"]').text()).toContain('Счёт ещё не выставлен');
    expect(wrapper.find('[data-testid="download-invoice"]').exists()).toBe(false);
  });

  it.each(['fulfillment', 'completed'] as const)(
    '%s: оплачено, итог окончательный, счёт остаётся доступен',
    (scenario) => {
      const wrapper = mountSummary(scenario);

      expect(wrapper.text()).toContain('Итог заказа');
      expect(normalizeSpaces(wrapper.get('[data-testid="order-total"]').text())).toBe(
        '131 786,00 ₽',
      );
      expect(wrapper.get('[data-testid="payment-chip"]').text()).toContain('Счёт оплачен');
      expect(wrapper.text()).toContain('Позиция 10 не включена в заказ');
      expect(wrapper.find('[data-testid="download-invoice"]').exists()).toBe(true);
    },
  );
});

describe('OrderItems', () => {
  it('выводит семантический список из 10 позиций с подобранными и ожидающей', () => {
    const order = buildScenario('offer_ready');
    const wrapper = mount(OrderItems, {
      props: { items: order.items },
      global: { stubs: { ...quasarStubs } },
    });

    expect(wrapper.find('ol.items-list').exists()).toBe(true);
    expect(wrapper.findAll('li.item-card')).toHaveLength(10);
    expect(wrapper.findAll('[data-item-status="matched"]')).toHaveLength(9);
    expect(wrapper.findAll('[data-item-status="pending"]')).toHaveLength(1);

    const first = wrapper.get('[data-item-id="1"]');
    expect(first.text()).toContain('Труба НПВХ для наружной канализации SN4 Ду110, 3 м');
    expect(first.text()).toContain('Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм');
    expect(first.text()).toContain('DEMO-001');
    expect(normalizeSpaces(first.text())).toContain('8 шт.');
    expect(normalizeSpaces(first.text())).toContain('2 038,00 ₽');
    expect(normalizeSpaces(first.text())).toContain('16 304,00 ₽');
    expect(first.text()).toContain('2-3 рабочих дня после оплаты');
  });

  it('позиция 10 ожидает подбора: прочерки и пояснение вместо нулевой цены', () => {
    const order = buildScenario('offer_ready');
    const wrapper = mount(OrderItems, {
      props: { items: order.items },
      global: { stubs: { ...quasarStubs } },
    });
    const pending = wrapper.get('[data-item-id="10"]');

    expect(pending.attributes('data-item-status')).toBe('pending');
    expect(pending.text()).toContain('Тройник DN160/110 45°');
    expect(pending.text()).toContain('Ожидает подбора');
    expect(normalizeSpaces(pending.text())).toContain('4 шт.');
    expect(pending.text()).toContain('—');
    expect(pending.text()).not.toContain('0,00 ₽');
    expect(pending.text()).toContain('не входит в итог и счёт');
    expect(pending.find('[data-testid="item-unit-price-10"]').exists()).toBe(false);
    expect(pending.find('[data-testid="item-line-total-10"]').exists()).toBe(false);
  });

  it('в fulfillment исключённая позиция помечена «Не включена в заказ»', () => {
    const order = buildScenario('fulfillment');
    const wrapper = mount(OrderItems, {
      props: { items: order.items },
      global: { stubs: { ...quasarStubs } },
    });
    const excluded = wrapper.get('[data-item-id="10"]');

    expect(excluded.attributes('data-item-status')).toBe('excluded');
    expect(excluded.text()).toContain('Не включена в заказ');
    expect(excluded.text()).toContain('Аналог не подобран');
    expect(excluded.text()).not.toContain('0,00 ₽');
  });
});

describe('PayerCard', () => {
  it('показывает реквизиты, email и пометку об учебных данных', () => {
    const wrapper = mount(PayerCard, {
      props: { payer: buildScenario('offer_ready').payer },
      global: { stubs: { ...quasarStubs } },
    });

    expect(wrapper.text()).toContain('ООО Учебный покупатель');
    expect(wrapper.text()).toContain('0000000000');
    expect(wrapper.text()).toContain('000000000');
    expect(wrapper.text()).toContain('Учебный адрес, дом 0');
    expect(wrapper.get('a[href="mailto:buyer@example.com"]').text()).toBe('buyer@example.com');
    expect(wrapper.text()).toContain('Учебные данные');
    expect(wrapper.text()).toContain('Не для реальных платежей');
  });
});

describe('DemoScenarioDrawer', () => {
  it('показывает все шесть сценариев, отмечает текущий и эмитит выбор и сброс', async () => {
    const wrapper = mount(DemoScenarioDrawer, {
      props: {
        modelValue: true,
        currentScenario: 'matching',
      },
      global: { stubs: { ...quasarStubs } },
    });

    const options = wrapper.findAll('.demo-option');
    expect(options).toHaveLength(6);
    expect(wrapper.get('[data-testid="demo-option-matching"]').classes()).toContain('is-active');
    expect(wrapper.get('[data-testid="demo-option-matching"]').attributes('aria-pressed')).toBe(
      'true',
    );

    await wrapper.get('[data-testid="demo-option-clarification"]').trigger('click');
    expect(wrapper.emitted('select')?.[0]).toEqual(['clarification']);

    await wrapper.get('[data-testid="demo-reset"]').trigger('click');
    expect(wrapper.emitted('reset')).toHaveLength(1);
  });

  it('показывает сообщение об ошибке', () => {
    const wrapper = mount(DemoScenarioDrawer, {
      props: {
        modelValue: true,
        currentScenario: 'offer_ready',
        errorMessage: 'Не удалось переключить сценарий',
      },
      global: { stubs: { ...quasarStubs } },
    });

    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось переключить сценарий');
  });
});

describe('StatusChip', () => {
  it('передаёт статус текстом и иконкой', () => {
    const wrapper = mount(StatusChip, {
      props: { label: 'Ожидает подбора', tone: 'attention', icon: 'sym_r_schedule' },
      global: { stubs: { ...quasarStubs } },
    });

    expect(wrapper.text()).toContain('Ожидает подбора');
    expect(wrapper.classes()).toContain('status-chip--attention');
    expect(wrapper.find('[data-icon="sym_r_schedule"]').exists()).toBe(true);
  });
});
