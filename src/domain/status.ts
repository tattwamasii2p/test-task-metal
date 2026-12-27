import type {
  DemoScenarioId,
  ItemStatus,
  PaymentStatus,
  ProcessingStatus,
  StatusTone,
} from '@/types/order';

export const DEFAULT_SCENARIO: DemoScenarioId = 'offer_ready';

export interface ProcessingStatusMeta {
  label: string;
  description: string;
  nextStep: string;
  actionRequired: boolean;
  tone: StatusTone;
  icon: string;
}

export interface PaymentStatusMeta {
  label: string;
  description: string;
  tone: StatusTone;
  icon: string;
}

export interface ItemStatusMeta {
  label: string;
  tone: StatusTone;
  icon: string;
}

export interface ScenarioMeta {
  id: DemoScenarioId;
  title: string;
  description: string;
}

export type MainStepStatus = Exclude<ProcessingStatus, 'clarification'>;

export interface MainStep {
  status: MainStepStatus;
  label: string;
}

export const MAIN_STEPS: readonly MainStep[] = [
  { status: 'received', label: 'Заявка получена' },
  { status: 'matching', label: 'Подбираем товары' },
  { status: 'offer_ready', label: 'Предложение готово' },
  { status: 'fulfillment', label: 'Заказ в работе' },
  { status: 'completed', label: 'Заявка закрыта' },
];

export const PROCESSING_META: Record<ProcessingStatus, ProcessingStatusMeta> = {
  received: {
    label: 'Заявка получена',
    description:
      'Заявка поступила в систему. Подбор товаров у поставщиков ещё не начался — мы сообщим, когда он начнётся.',
    nextStep: 'Начнём подбирать товары и покажем предложение, когда оно появится.',
    actionRequired: false,
    tone: 'info',
    icon: 'sym_r_inbox',
  },
  matching: {
    label: 'Подбираем товары',
    description:
      'Менеджер подбирает аналоги у поставщиков. Уже подобранные позиции можно изучить в составе заявки.',
    nextStep: 'Когда предложение будет готово, здесь появится счёт для проверки и оплаты.',
    actionRequired: false,
    tone: 'brand',
    icon: 'sym_r_manage_search',
  },
  clarification: {
    label: 'Нужно уточнение',
    description: 'Чтобы продолжить подбор, нужно ваше подтверждение по позиции 10.',
    nextStep: 'После подтверждения сформируем предложение и счёт по подобранным позициям.',
    actionRequired: true,
    tone: 'attention',
    icon: 'sym_r_pending_actions',
  },
  offer_ready: {
    label: 'Предложение готово',
    description:
      'Счёт сформирован по 9 подобранным позициям. Позиция 10 ещё ожидает подбора — она не входит в сумму и счёт.',
    nextStep:
      'Проверьте состав заявки и скачайте счёт. Итог может увеличиться, если поставщик предложит позицию 10.',
    actionRequired: true,
    tone: 'brand',
    icon: 'sym_r_receipt_long',
  },
  fulfillment: {
    label: 'Заказ в работе',
    description:
      'Оплата получена. Подобранные позиции готовятся к отгрузке по срокам, указанным в составе заявки.',
    nextStep: 'После отгрузки всех позиций заявка будет закрыта.',
    actionRequired: false,
    tone: 'success',
    icon: 'sym_r_local_shipping',
  },
  completed: {
    label: 'Заявка закрыта',
    description:
      'Все включённые в заказ позиции отгружены. Позиция 10 в заказ не вошла — аналог не подобран.',
    nextStep: 'Заявка завершена. Счёт и состав заказа остаются доступны на этой странице.',
    actionRequired: false,
    tone: 'success',
    icon: 'sym_r_task_alt',
  },
};

export const PAYMENT_META: Record<PaymentStatus, PaymentStatusMeta> = {
  not_invoiced: {
    label: 'Счёт ещё не выставлен',
    description: 'Счёт появится после формирования предложения.',
    tone: 'neutral',
    icon: 'sym_r_receipt_long',
  },
  unpaid: {
    label: 'Счёт не оплачен',
    description:
      'Счёт сформирован, оплата пока не подтверждена. В учебном прототипе оплата не проводится.',
    tone: 'attention',
    icon: 'sym_r_schedule',
  },
  paid: {
    label: 'Счёт оплачен',
    description: 'Оплата подтверждена. Заказ передан в работу.',
    tone: 'success',
    icon: 'sym_r_check_circle',
  },
};

export const ITEM_STATUS_META: Record<ItemStatus, ItemStatusMeta> = {
  matched: {
    label: 'Подобран',
    tone: 'success',
    icon: 'sym_r_check_circle',
  },
  pending: {
    label: 'Ожидает подбора',
    tone: 'attention',
    icon: 'sym_r_schedule',
  },
  clarification: {
    label: 'Нужно уточнение',
    tone: 'attention',
    icon: 'sym_r_pending_actions',
  },
  excluded: {
    label: 'Не включена в заказ',
    tone: 'neutral',
    icon: 'sym_r_remove_circle',
  },
};

export const SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: 'received',
    title: 'Заявка получена',
    description: '0 из 10 позиций подобрано, счёт ещё не выставлен',
  },
  {
    id: 'matching',
    title: 'Подбираем товары',
    description: '6 из 10 позиций подобрано, показана предварительная оценка',
  },
  {
    id: 'clarification',
    title: 'Нужно уточнение',
    description: '9 из 10 позиций подобрано, ждём подтверждения по позиции 10',
  },
  {
    id: 'offer_ready',
    title: 'Предложение готово',
    description: 'Исходные данные: 9 из 10 позиций, счёт сформирован и не оплачен',
  },
  {
    id: 'fulfillment',
    title: 'Заказ в работе',
    description: 'Счёт оплачен, 9 позиций готовятся к отгрузке, позиция 10 не включена',
  },
  {
    id: 'completed',
    title: 'Заявка закрыта',
    description: 'Счёт оплачен, заказ завершён, документы остаются доступны',
  },
];

export const SCENARIO_META = Object.fromEntries(
  SCENARIOS.map((scenario) => [scenario.id, scenario]),
) as Record<DemoScenarioId, ScenarioMeta>;

export function isDemoScenarioId(value: unknown): value is DemoScenarioId {
  return (
    typeof value === 'string' &&
    (SCENARIOS as readonly { id: string }[]).some((scenario) => scenario.id === value)
  );
}

/** Индекс активного этапа в основной линейке из пяти шагов. */
export function getActiveStepIndex(status: ProcessingStatus): number {
  switch (status) {
    case 'received':
      return 0;
    case 'matching':
    case 'clarification':
      return 1;
    case 'offer_ready':
      return 2;
    case 'fulfillment':
      return 3;
    case 'completed':
      return 4;
  }
}
