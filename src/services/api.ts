import { DEFAULT_MOCK_LATENCY_MS } from '@/domain/constants';
import { MockBuyerApi, type BuyerApi } from '@/mock/mockBuyerApi';

function parseMockLatency(rawValue: string | undefined): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return DEFAULT_MOCK_LATENCY_MS;
  }

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_MOCK_LATENCY_MS;
}

/**
 * В прототипе всегда используется встроенный mock-адаптер.
 * Позже здесь можно будет выбрать HTTP-реализацию BuyerApi без изменения экранов.
 */
export const buyerApi: BuyerApi = new MockBuyerApi({
  latencyMs: parseMockLatency(import.meta.env.VITE_MOCK_LATENCY_MS),
});

export type { BuyerApi };
