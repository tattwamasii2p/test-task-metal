import { describe, expect, it } from 'vitest';
import {
  getActiveStepIndex,
  isDemoScenarioId,
  ITEM_STATUS_META,
  MAIN_STEPS,
  PAYMENT_META,
  PROCESSING_META,
  SCENARIO_META,
  SCENARIOS,
  type MainStepStatus,
} from '@/domain/status';
import type { ItemStatus, PaymentStatus, ProcessingStatus } from '@/types/order';

describe('доменные статусы', () => {
  it('содержит все статусы обработки и только clarification/offer_ready требуют действия', () => {
    const statuses: ProcessingStatus[] = [
      'received',
      'matching',
      'clarification',
      'offer_ready',
      'fulfillment',
      'completed',
    ];

    for (const status of statuses) {
      const meta = PROCESSING_META[status];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(0);
      expect(meta.nextStep.length).toBeGreaterThan(0);
      expect(meta.actionRequired).toBe(status === 'clarification' || status === 'offer_ready');
    }
  });

  it('содержит все статусы оплаты', () => {
    const statuses: PaymentStatus[] = ['not_invoiced', 'unpaid', 'paid'];

    for (const status of statuses) {
      expect(PAYMENT_META[status].label.length).toBeGreaterThan(0);
      expect(PAYMENT_META[status].description.length).toBeGreaterThan(0);
    }
  });

  it('содержит все статусы позиций', () => {
    const statuses: ItemStatus[] = ['matched', 'pending', 'clarification', 'excluded'];

    for (const status of statuses) {
      expect(ITEM_STATUS_META[status].label.length).toBeGreaterThan(0);
      expect(ITEM_STATUS_META[status].icon.length).toBeGreaterThan(0);
    }
  });

  it('основная линейка состоит из пяти этапов и корректно определяет текущий', () => {
    expect(MAIN_STEPS.map((step) => step.status)).toEqual([
      'received',
      'matching',
      'offer_ready',
      'fulfillment',
      'completed',
    ] satisfies MainStepStatus[]);

    expect(getActiveStepIndex('received')).toBe(0);
    expect(getActiveStepIndex('matching')).toBe(1);
    expect(getActiveStepIndex('clarification')).toBe(1);
    expect(getActiveStepIndex('offer_ready')).toBe(2);
    expect(getActiveStepIndex('fulfillment')).toBe(3);
    expect(getActiveStepIndex('completed')).toBe(4);
  });

  it('описывает ровно шесть демо-сценариев', () => {
    expect(SCENARIOS.map((scenario) => scenario.id)).toEqual([
      'received',
      'matching',
      'clarification',
      'offer_ready',
      'fulfillment',
      'completed',
    ]);

    for (const scenario of SCENARIOS) {
      expect(SCENARIO_META[scenario.id]).toBe(scenario);
      expect(scenario.title.length).toBeGreaterThan(0);
      expect(scenario.description.length).toBeGreaterThan(0);
    }
  });

  it('валидирует идентификатор сценария', () => {
    expect(isDemoScenarioId('offer_ready')).toBe(true);
    expect(isDemoScenarioId('clarification')).toBe(true);
    expect(isDemoScenarioId('unknown')).toBe(false);
    expect(isDemoScenarioId(null)).toBe(false);
    expect(isDemoScenarioId(42)).toBe(false);
  });
});
