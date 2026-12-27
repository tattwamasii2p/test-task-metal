import { DEFAULT_SCENARIO, isDemoScenarioId } from '@/domain/status';
import { DEFAULT_MOCK_LATENCY_MS, DEMO_STORAGE_KEY, ORDER_ID } from '@/domain/constants';
import type { DemoScenarioId, Order } from '@/types/order';
import { buildScenario } from './scenarios';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BuyerApi {
  getOrder(orderId: string): Promise<Order>;
  setScenario(scenario: DemoScenarioId): Promise<Order>;
  confirmClarification(orderId: string): Promise<Order>;
  resetDemo(): Promise<Order>;
}

export interface MockBuyerApiOptions {
  latencyMs?: number;
  /** undefined — взять window.localStorage; null — работать только в памяти. */
  storage?: StorageLike | null;
  /** Строка query-параметров, например «?scenario=matching». */
  search?: string;
}

export class OrderNotFoundError extends Error {
  constructor(orderId: string) {
    super(`Заявка №${orderId} не найдена`);
    this.name = 'OrderNotFoundError';
  }
}

export class InvalidScenarioError extends Error {
  constructor() {
    super('Неизвестный демо-сценарий');
    this.name = 'InvalidScenarioError';
  }
}

export class InvalidTransitionError extends Error {
  constructor() {
    super('Подтверждение уточнения доступно только в состоянии «Нужно уточнение»');
    this.name = 'InvalidTransitionError';
  }
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Доступ к localStorage может быть запрещён настройками браузера.
  }

  return null;
}

function getDefaultSearch(): string {
  return typeof window !== 'undefined' ? window.location.search : '';
}

function parseLatency(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value < 0) {
    return DEFAULT_MOCK_LATENCY_MS;
  }

  return Math.trunc(value);
}

export class MockBuyerApi implements BuyerApi {
  private readonly latencyMs: number;
  private readonly storage: StorageLike | null;
  private currentScenario: DemoScenarioId;

  constructor(options: MockBuyerApiOptions = {}) {
    this.latencyMs = parseLatency(options.latencyMs);
    this.storage = options.storage === undefined ? getDefaultStorage() : options.storage;
    this.currentScenario = this.resolveInitialScenario(options.search ?? getDefaultSearch());
  }

  async getOrder(orderId: string): Promise<Order> {
    await this.wait();

    if (orderId !== ORDER_ID) {
      throw new OrderNotFoundError(orderId);
    }

    return buildScenario(this.currentScenario);
  }

  async setScenario(scenario: DemoScenarioId): Promise<Order> {
    await this.wait();

    if (!isDemoScenarioId(scenario)) {
      throw new InvalidScenarioError();
    }

    this.currentScenario = scenario;
    this.persistScenario(scenario);

    return buildScenario(scenario);
  }

  async confirmClarification(orderId: string): Promise<Order> {
    await this.wait();

    if (orderId !== ORDER_ID) {
      throw new OrderNotFoundError(orderId);
    }

    if (this.currentScenario !== 'clarification') {
      throw new InvalidTransitionError();
    }

    this.currentScenario = 'offer_ready';
    this.persistScenario('offer_ready');

    return buildScenario('offer_ready');
  }

  async resetDemo(): Promise<Order> {
    await this.wait();

    this.currentScenario = DEFAULT_SCENARIO;
    this.clearStoredScenario();

    return buildScenario(DEFAULT_SCENARIO);
  }

  private resolveInitialScenario(search: string): DemoScenarioId {
    const queryScenario = new URLSearchParams(search).get('scenario');

    if (isDemoScenarioId(queryScenario)) {
      this.persistScenario(queryScenario);
      return queryScenario;
    }

    const storedScenario = this.readStoredScenario();

    if (storedScenario !== null) {
      return storedScenario;
    }

    return DEFAULT_SCENARIO;
  }

  private readStoredScenario(): DemoScenarioId | null {
    if (!this.storage) {
      return null;
    }

    try {
      const rawValue = this.storage.getItem(DEMO_STORAGE_KEY);

      if (!rawValue) {
        return null;
      }

      const parsed: unknown = JSON.parse(rawValue);

      if (typeof parsed === 'object' && parsed !== null && 'scenario' in parsed) {
        const scenario = parsed.scenario;
        return isDemoScenarioId(scenario) ? scenario : null;
      }
    } catch {
      // Повреждённые данные или недоступное хранилище — используем сценарий по умолчанию.
    }

    return null;
  }

  private persistScenario(scenario: DemoScenarioId): void {
    if (!this.storage) {
      return;
    }

    try {
      this.storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ scenario }));
    } catch {
      // Если хранилище переполнено или запрещено, демо продолжит работать в памяти.
    }
  }

  private clearStoredScenario(): void {
    if (!this.storage) {
      return;
    }

    try {
      this.storage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Игнорируем недоступность хранилища.
    }
  }

  private async wait(): Promise<void> {
    if (this.latencyMs <= 0) {
      return;
    }

    await new Promise<void>((resolve) => {
      setTimeout(resolve, this.latencyMs);
    });
  }
}
