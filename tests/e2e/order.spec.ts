import { readFile } from 'node:fs/promises';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => {
      errors.push(error.message);
    });

    await use(errors);

    expect(errors, 'В консоли браузера не должно быть ошибок').toEqual([]);
  },
});

function clean(value: string): string {
  return value
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function normalizedText(locator: Locator): Promise<string> {
  return clean(await locator.innerText());
}

async function openOrder(page: Page, path = '/orders/853933'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('h1#status-heading')).toBeVisible();
}

async function openDemo(page: Page): Promise<void> {
  await page.getByTestId('open-demo').click();
  await expect(page.getByTestId('demo-panel')).toBeVisible();
}

async function chooseScenario(page: Page, scenario: string): Promise<void> {
  await openDemo(page);
  await page.getByTestId(`demo-option-${scenario}`).click();
  await expect(page.getByTestId('demo-panel')).toBeHidden();
}

async function expectTotal(page: Page, expected: string): Promise<void> {
  const total = page.getByTestId('order-total');
  await expect(total).toBeVisible();
  expect(await normalizedText(total)).toBe(expected);
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));

  expect(overflow.document).toBeLessThanOrEqual(overflow.viewport);
  expect(overflow.body).toBeLessThanOrEqual(overflow.viewport);
}

test.describe('исходная заявка 853933', () => {
  test('открывается по прямому адресу с исходными данными и счётом', async ({ page }) => {
    await openOrder(page);

    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expect(page.getByTestId('demo-marker')).toContainText('Демо-режим');
    await expect(page.locator('.site-header')).toContainText('853933');
    await expect(page.locator('h1')).toHaveCount(1);

    await expect(page.locator('li.item-card')).toHaveCount(10);
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(9);
    await expect(page.locator('[data-item-status="pending"]')).toHaveCount(1);
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.getByTestId('total-caption')).toContainText('позиция 10 ожидает подбора');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт не оплачен');

    const pending = page.locator('[data-item-id="10"]');
    await expect(pending).toHaveAttribute('data-item-status', 'pending');
    await expect(pending).toContainText('Ожидает подбора');
    const pendingText = clean(await pending.innerText());
    expect(pendingText).toContain('Тройник DN160/110 45°');
    expect(pendingText).toContain('4 шт.');
    expect(pendingText).toContain('—');
    expect(pendingText).not.toContain('0,00');

    const first = page.locator('[data-item-id="1"]');
    const firstText = clean(await first.innerText());
    expect(firstText).toContain('Труба НПВХ для наружной канализации SN4 Ду110, 3 м');
    expect(firstText).toContain('Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм');
    expect(firstText).toContain('DEMO-001');
    expect(firstText).toContain('2 038,00 ₽');
    expect(firstText).toContain('16 304,00 ₽');
    expect(firstText).toContain('2-3 рабочих дня после оплаты');

    const download = page.getByTestId('download-invoice');
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute('href', '/materials/invoice-demo.pdf');
    await expect(download).toHaveAttribute('download', 'invoice-DEMO-853933.pdf');
    await expect(page.getByTestId('action-card')).toContainText('Скачать счёт PDF');

    const payer = page.getByTestId('payer-card');
    await expect(payer).toContainText('ООО Учебный покупатель');
    await expect(payer).toContainText('0000000000');
    await expect(payer).toContainText('buyer@example.com');
    await expect(payer).toContainText('Не для реальных платежей');
  });

  test('корневой адрес перенаправляет на /orders/853933, перезагрузка сохраняет страницу', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/orders\/853933$/);
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');

    await page.reload();
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expect(page.locator('li.item-card')).toHaveCount(10);
    await expectTotal(page, '131 786,00 ₽');
  });

  test('неизвестная заявка и неизвестный маршрут показывают понятные состояния', async ({
    page,
  }) => {
    await page.goto('/orders/000000');
    await expect(page.locator('.state-card')).toContainText('Заявка №000000 не найдена');
    await page.getByTestId('error-to-order').click();
    await expect(page).toHaveURL(/\/orders\/853933$/);
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');

    await page.goto('/unknown-page');
    await expect(page.locator('h1')).toContainText('Страница не найдена');
    await page.getByTestId('not-found-to-order').click();
    await expect(page).toHaveURL(/\/orders\/853933$/);
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
  });

  test('все шесть демо-сценариев меняют статус, итог, оплату и состав', async ({ page }) => {
    await openOrder(page);

    // received
    await chooseScenario(page, 'received');
    await expect(page.locator('h1#status-heading')).toContainText('Заявка получена');
    await expect(page.getByTestId('demo-marker')).toContainText('Заявка получена');
    await expectTotal(page, 'Итог ещё не сформирован');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт ещё не выставлен');
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(0);
    await expect(page.locator('[data-item-status="pending"]')).toHaveCount(10);
    await expect(page.locator('a[download]')).toHaveCount(0);
    await expect(page.locator('[data-testid="action-card"]')).toHaveCount(0);
    await expect(page.locator('.items-list')).not.toContainText('0,00');

    // matching
    await chooseScenario(page, 'matching');
    await expect(page.locator('h1#status-heading')).toContainText('Подбираем товары');
    await expect(page.locator('.summary-card')).toContainText('Предварительная оценка');
    await expectTotal(page, '64 324,00 ₽');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт ещё не выставлен');
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(6);
    await expect(page.locator('[data-item-status="pending"]')).toHaveCount(4);
    await expect(page.locator('a[download]')).toHaveCount(0);
    await expect(page.locator('.summary-card')).toContainText('Это не счёт');

    // clarification
    await chooseScenario(page, 'clarification');
    await expect(page.locator('h1#status-heading')).toContainText('Нужно уточнение');
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт ещё не выставлен');
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(9);
    await expect(page.locator('[data-item-id="10"]')).toHaveAttribute(
      'data-item-status',
      'clarification',
    );
    await expect(page.locator('a[download]')).toHaveCount(0);
    await expect(page.getByTestId('action-card')).toContainText('Требуется ваше действие');
    await expect(page.getByTestId('confirm-clarification')).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toContainText('Нужно уточнение');

    // offer_ready
    await chooseScenario(page, 'offer_ready');
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт не оплачен');
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(9);
    await expect(page.locator('[data-item-status="pending"]')).toHaveCount(1);
    await expect(page.getByTestId('download-invoice')).toBeVisible();
    await expect(page.getByTestId('action-card')).toContainText('скачайте счёт');

    // fulfillment
    await chooseScenario(page, 'fulfillment');
    await expect(page.locator('h1#status-heading')).toContainText('Заказ в работе');
    await expect(page.locator('.summary-card')).toContainText('Итог заказа');
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт оплачен');
    await expect(page.locator('[data-item-status="matched"]')).toHaveCount(9);
    await expect(page.locator('[data-item-status="excluded"]')).toHaveCount(1);
    await expect(page.locator('[data-item-id="10"]')).toContainText('Не включена в заказ');
    await expect(page.getByTestId('download-invoice')).toBeVisible();
    await expect(page.locator('[data-testid="action-card"]')).toHaveCount(0);
    await expect(page.getByTestId('download-invoice-mobile')).toHaveCount(0);

    // completed
    await chooseScenario(page, 'completed');
    await expect(page.locator('h1#status-heading')).toContainText('Заявка закрыта');
    await expect(page.locator('.summary-card')).toContainText('Итог заказа');
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт оплачен');
    await expect(page.locator('[data-item-status="excluded"]')).toHaveCount(1);
    await expect(page.getByTestId('download-invoice')).toBeVisible();
    await expect(page.locator('[data-testid="action-card"]')).toHaveCount(0);

    const stored = await page.evaluate(() => window.localStorage.getItem('buyer-cabinet:demo:v1'));
    expect(stored).toBe(JSON.stringify({ scenario: 'completed' }));

    await page.reload();
    await expect(page.locator('h1#status-heading')).toContainText('Заявка закрыта');
    await expect(page.getByTestId('demo-marker')).toContainText('Заявка закрыта');
  });

  test('подтверждение уточнения переводит заявку в «Предложение готово»', async ({ page }) => {
    await openOrder(page, '/orders/853933?scenario=clarification');

    await expect(page.locator('h1#status-heading')).toContainText('Нужно уточнение');
    await expect(page.getByTestId('confirm-clarification')).toBeVisible();

    await page.getByTestId('confirm-clarification').click();

    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expectTotal(page, '131 786,00 ₽');
    await expect(page.locator('[data-item-id="10"]')).toHaveAttribute(
      'data-item-status',
      'pending',
    );
    await expect(page.getByTestId('payment-chip')).toContainText('Счёт не оплачен');
    await expect(page.getByTestId('download-invoice')).toBeVisible();
    await expect(page.getByTestId('action-card')).toContainText('Проверьте предложение');
    await expect(page).not.toHaveURL(/scenario=/);

    const stored = await page.evaluate(() => window.localStorage.getItem('buyer-cabinet:demo:v1'));
    expect(stored).toBe(JSON.stringify({ scenario: 'offer_ready' }));
  });

  test('query-параметр и localStorage сохраняют сценарий, сброс возвращает исходные данные', async ({
    page,
  }) => {
    await openOrder(page, '/orders/853933?scenario=matching');

    await expect(page.locator('h1#status-heading')).toContainText('Подбираем товары');
    expect(await page.evaluate(() => window.localStorage.getItem('buyer-cabinet:demo:v1'))).toBe(
      JSON.stringify({ scenario: 'matching' }),
    );

    await page.reload();
    await expect(page.locator('h1#status-heading')).toContainText('Подбираем товары');

    await openDemo(page);
    await expect(page.getByTestId('demo-option-matching')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('demo-reset').click();
    await expect(page.getByTestId('demo-panel')).toBeHidden();
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expect(page).not.toHaveURL(/scenario=/);
    expect(
      await page.evaluate(() => window.localStorage.getItem('buyer-cabinet:demo:v1')),
    ).toBeNull();

    await openOrder(page, '/orders/853933?scenario=unknown');
    await expect(page.locator('h1#status-heading')).toContainText('Предложение готово');
    await expectTotal(page, '131 786,00 ₽');
  });

  test('счёт скачивается как PDF с правильным именем файла', async ({ page }) => {
    await openOrder(page);

    const response = await page.request.get('/materials/invoice-demo.pdf');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    const body = await response.body();
    expect(body.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-invoice').click(),
    ]);

    expect(download.suggestedFilename()).toBe('invoice-DEMO-853933.pdf');
    const downloadPath = await download.path();
    expect(downloadPath).not.toBeNull();
    const downloaded = await readFile(downloadPath);
    expect(downloaded.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(downloaded.byteLength).toBe(body.byteLength);
  });
});

test.describe('адаптивность и доступность', () => {
  test('на ширинах 360–1440 px нет горизонтального скролла, порядок блоков сохраняется', async ({
    page,
  }) => {
    for (const width of [360, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await openOrder(page);
      await expectTotal(page, '131 786,00 ₽');
      await expectNoHorizontalOverflow(page);

      if (width <= 599) {
        await expect(page.getByTestId('download-invoice-mobile')).toBeVisible();
        const box = await page.locator('.mobile-invoice-bar').boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeLessThanOrEqual(width);
        expect(box!.y + box!.height).toBeLessThanOrEqual(900 + 1);
      } else {
        await expect(page.getByTestId('download-invoice-mobile')).toBeHidden();
      }
    }
  });

  test.describe('мобильный экран 360 px', () => {
    test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });

    test('блоки идут в порядке статус → итог → позиции → плательщик, панель счёта не перекрывает контент', async ({
      page,
    }) => {
      await openOrder(page);
      await expectTotal(page, '131 786,00 ₽');
      await expectNoHorizontalOverflow(page);

      const hero = await page.locator('.order-layout__hero').boundingBox();
      const summary = await page.locator('.order-layout__summary').boundingBox();
      const items = await page.locator('.order-layout__items').boundingBox();
      const payer = await page.locator('.order-layout__payer').boundingBox();

      expect(hero).not.toBeNull();
      expect(summary).not.toBeNull();
      expect(items).not.toBeNull();
      expect(payer).not.toBeNull();
      expect(summary!.y).toBeGreaterThanOrEqual(hero!.y + hero!.height - 1);
      expect(items!.y).toBeGreaterThanOrEqual(summary!.y + summary!.height - 1);
      expect(payer!.y).toBeGreaterThanOrEqual(items!.y + items!.height - 1);

      const bar = page.locator('.mobile-invoice-bar');
      await expect(bar).toBeVisible();
      await expect(page.getByTestId('download-invoice-mobile')).toBeVisible();

      await page.locator('.site-footer').scrollIntoViewIfNeeded();
      const footerNote = await page.locator('.site-footer__note').boundingBox();
      const barBox = await bar.boundingBox();
      expect(footerNote).not.toBeNull();
      expect(barBox).not.toBeNull();
      expect(footerNote!.y + footerNote!.height).toBeLessThanOrEqual(barBox!.y + 1);

      // Длинные названия не обрезаны и не создают горизонтальный скролл внутри карточек.
      const item10 = page.locator('[data-item-id="10"]');
      await expect(item10).toContainText('Тройник DN160/110 45°');
      const cardOverflow = await item10.evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(cardOverflow.scrollWidth).toBeLessThanOrEqual(cardOverflow.clientWidth + 1);

      const textStyle = await page
        .locator('[data-item-id="1"] .item-card__client-name')
        .evaluate((element) => {
          const style = window.getComputedStyle(element);
          return { textOverflow: style.textOverflow, whiteSpace: style.whiteSpace };
        });
      expect(textStyle.textOverflow).not.toBe('ellipsis');
      expect(textStyle.whiteSpace).not.toBe('nowrap');
    });

    test('мобильная панель счёта скачивает PDF, демо-режим открывается на весь экран', async ({
      page,
    }) => {
      await openOrder(page);
      await expectNoHorizontalOverflow(page);

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId('download-invoice-mobile').click(),
      ]);
      expect(download.suggestedFilename()).toBe('invoice-DEMO-853933.pdf');

      await openDemo(page);
      const panel = page.getByTestId('demo-panel');
      await expect(panel).toBeVisible();
      const panelBox = await panel.boundingBox();
      expect(panelBox).not.toBeNull();
      expect(panelBox!.width).toBeLessThanOrEqual(360);

      await page.getByTestId('demo-option-fulfillment').click();
      await expect(panel).toBeHidden();
      await expect(page.locator('h1#status-heading')).toContainText('Заказ в работе');
      await expect(page.getByTestId('download-invoice-mobile')).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });
  });

  test('иконки рендерятся локальным шрифтом Material Symbols Rounded', async ({ page }) => {
    await openOrder(page);

    const info = await page.evaluate(async () => {
      await document.fonts.ready;
      const icons = [...document.querySelectorAll('.q-icon')];
      const first = icons[0];
      const style = first ? window.getComputedStyle(first) : null;

      return {
        total: icons.length,
        rounded: icons.filter((icon) => icon.classList.contains('material-symbols-rounded')).length,
        legacy: document.querySelectorAll('.q-icon.material-icons').length,
        fontFamily: style?.fontFamily ?? '',
        fontLoaded: document.fonts.check('24px "Material Symbols Rounded"'),
      };
    });

    expect(info.total).toBeGreaterThan(20);
    expect(info.rounded).toBe(info.total);
    expect(info.legacy).toBe(0);
    expect(info.fontFamily).toContain('Material Symbols Rounded');
    expect(info.fontLoaded).toBe(true);
  });

  test('страница не делает запросов к внешним доменам и CDN', async ({ page, baseURL }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await openOrder(page);
    await expect(page.locator('li.item-card')).toHaveCount(10);
    await expectTotal(page, '131 786,00 ₽');

    const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin;
    const external = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:')) {
        return false;
      }
      return new URL(url).origin !== origin;
    });

    expect(external).toEqual([]);
  });

  test('шаги, ориентиры и демо-панель доступны с клавиатуры', async ({ page }) => {
    await openOrder(page);

    await expect(page.locator('header.site-header')).toBeVisible();
    await expect(page.locator('main#order-content')).toBeVisible();
    await expect(page.locator('footer.site-footer')).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(page.locator('[aria-current="step"]')).toContainText('Предложение готово');

    const demoButton = page.getByTestId('open-demo');
    await demoButton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('demo-panel')).toBeVisible();

    await expect
      .poll(async () =>
        page.evaluate(() => Boolean(document.activeElement?.closest('.demo-panel'))),
      )
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('demo-panel')).toBeHidden();
  });
});
