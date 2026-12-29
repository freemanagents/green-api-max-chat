import { expect, test as base, type Page } from "@playwright/test";
import { FakeGreenApi, ID, TOKEN } from "./fake-green-api";

const test = base.extend<{ api: FakeGreenApi }>({
  api: [
    async ({ context }, use) => {
      const api = new FakeGreenApi();
      await api.install(context);
      await use(api);
    },
    { auto: true },
  ],
});

async function login(page: Page, token = TOKEN) {
  await page.goto("/");
  await page.getByLabel("idInstance").fill(ID);
  await page.getByLabel("apiTokenInstance").fill(token);
  await page.getByRole("button", { name: "Войти" }).click();
}

async function createChat(page: Page, phone = "8 999 123-45-67") {
  await page.getByRole("button", { name: "Новый чат" }).first().click();
  await page.getByLabel("Номер телефона получателя").fill(phone);
  await page.getByRole("button", { name: "Создать" }).click();
}

async function send(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Сообщение" }).fill(text);
  await page.getByRole("button", { name: "Отправить" }).click();
}

const log = (page: Page) => page.getByRole("log");

test("сценарий из задания: вход, новый чат, сообщение, ответ", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  await expect(page.getByRole("heading", { name: "+7 999 123-45-67" })).toBeVisible();

  await send(page, "Здравствуйте! Заказ уже отправили?");
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();
  expect(api.sent).toEqual([{ chatId: "10000000", message: "Здравствуйте! Заказ уже отправили?" }]);

  api.status(1, "read");
  await expect(log(page).getByRole("img", { name: "Прочитано" })).toBeVisible();

  api.incoming("Да, сегодня утром");
  await expect(log(page).getByText("Да, сегодня утром")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Анна Петрова" })).toBeVisible();
  await expect.poll(() => api.queue.length).toBe(0);
});

test("неверные данные и неавторизованный инстанс не пускают в чат", async ({ page, api }) => {
  await login(page, "wrong");
  await expect(page.getByRole("alert")).toHaveText("Неверный apiTokenInstance");
  api.state = "notAuthorized";
  await page.getByLabel("apiTokenInstance").fill(TOKEN);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("alert")).toContainText("Инстанс не авторизован");
});

test("номер проверяется, повторный чат открывается без запроса", async ({ page, api }) => {
  await login(page);
  await createChat(page, "12345");
  await expect(page.getByRole("alert")).toContainText("Введите номер");
  expect(api.checks).toBe(0);
  await page.getByLabel("Номер телефона получателя").fill("+7 900 000-00-00");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(page.getByRole("alert")).toHaveText("На этом номере нет аккаунта");
  await page.getByLabel("Номер телефона получателя").fill("+7 999 123-45-67");
  await page.getByRole("button", { name: "Создать" }).click();
  await expect(log(page)).toBeVisible();

  if (page.viewportSize()!.width < 720) await page.getByRole("button", { name: "Назад к чатам" }).click();
  await createChat(page);
  await expect(log(page)).toBeVisible();
  expect(api.checks).toBe(2);
});

test("неотправленное сообщение можно повторить", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  api.sendError = { status: 466, body: "" };
  await send(page, "Проверка");
  await expect(log(page).getByText("Исчерпан лимит тарифа GREEN-API")).toBeVisible();
  api.sendError = null;
  await page.getByRole("button", { name: "Повторить" }).click();
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();
  expect(api.sent).toHaveLength(1);
});

test("ошибка отправки видна и в длинной переписке", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  for (let i = 0; i < 15; i++) api.incoming(`Сообщение ${i}`);
  await expect(log(page).getByText("Сообщение 14")).toBeInViewport();
  api.sendError = { status: 429, body: "" };
  await send(page, "Проверка");
  await expect(page.getByRole("button", { name: "Повторить" })).toBeInViewport({ ratio: 1 });
});

test("сбой удаления уведомления не даёт дублей", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  api.failDeletes = 1;
  api.incoming("Ровно один раз");
  await expect.poll(() => api.queue.length, { timeout: 8000 }).toBe(0);
  await expect(log(page).getByText("Ровно один раз")).toHaveCount(1);
});

test("переписка переживает перезагрузку, выход её стирает", async ({ page }) => {
  await login(page);
  await createChat(page);
  await send(page, "Сохранись");
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Сохранись/ })).toBeVisible();

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page.getByRole("heading", { name: "Вход в чат MAX" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("новый собеседник появляется в списке с непрочитанным", async ({ page, api }) => {
  await login(page);
  await expect(page.getByText("Здесь появятся ваши чаты")).toBeVisible();
  api.incoming("Добрый день", "20000000", "Игорь");
  await expect(page.getByLabel("Непрочитанных: 1")).toBeVisible();
  await expect(page).toHaveTitle(/^\(1\)/);
  await page.getByRole("button", { name: /Игорь/ }).click();
  await expect(log(page).getByText("Добрый день")).toBeVisible();
  await expect(page).toHaveTitle(/^Чат MAX/);
});

test("выключенный приём сообщений включается из чата", async ({ page, api }) => {
  api.settings.incomingWebhook = "no";
  await login(page);
  await page.getByRole("button", { name: "Включить" }).click();
  await expect(page.getByText("Приём сообщений включён")).toBeVisible();
  expect(api.settings).toMatchObject({ incomingWebhook: "yes", webhookUrl: "" });
});

test("вторая вкладка ждёт, пока закроется первая", async ({ page, context }) => {
  await login(page);
  await createChat(page);
  const second = await context.newPage();
  await login(second);
  await expect(second.getByText("Чат открыт в другой вкладке")).toBeVisible();
  await send(page, "Из первой вкладки");
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();
  await page.close();
  await expect(second.getByRole("button", { name: /Из первой вкладки/ })).toBeVisible();
});

test("Shift+Enter — новая строка, Enter — отправка, длинный текст не уходит", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  const input = page.getByRole("textbox", { name: "Сообщение" });
  await input.fill("Первая");
  await input.press("Shift+Enter");
  await input.pressSequentially("Вторая");
  await input.press("Enter");
  await expect.poll(() => api.sent[0]?.message).toBe("Первая\nВторая");
  await input.fill("а".repeat(4001));
  await expect(page.getByRole("button", { name: "Отправить" })).toBeDisabled();
});

test("отменённое создание чата не открывает его и не закрывает новое окно", async ({ page, api }) => {
  await login(page);
  api.checkDelayMs = 500;
  await createChat(page);
  await expect.poll(() => api.checks).toBe(1);
  await page.getByRole("button", { name: "Отмена" }).click();
  await page.getByRole("button", { name: "Новый чат" }).first().click();
  await page.waitForTimeout(900);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(log(page)).toHaveCount(0);
});

test("последнее сообщение остаётся видно, когда область переписки уменьшается", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  for (let i = 0; i < 30; i++) api.incoming(`Сообщение ${i}`);
  await expect(log(page).getByText("Сообщение 29")).toBeInViewport();
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height - 300 });
  await expect(log(page).getByText("Сообщение 29")).toBeInViewport({ ratio: 1 });
});

test("после создания чата можно сразу печатать", async ({ page }) => {
  await login(page);
  await createChat(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Сообщение" })).toBeFocused();
});

test("предложение включить приём появляется и после сбоя запроса настроек", async ({ page, api }) => {
  api.settings.incomingWebhook = "no";
  api.failSettings = 1;
  await login(page);
  await expect(page.getByRole("button", { name: "Включить" })).toBeVisible();
});

test("чат работает и выходит, когда браузер запрещает хранилище", async ({ page, api }) => {
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    }
    navigator.locks.request = () => Promise.reject(new DOMException("denied", "SecurityError"));
  });
  await login(page);
  await createChat(page);
  await send(page, "Без хранилища");
  await expect.poll(() => api.sent.length).toBe(1);
  api.incoming("Ответ без хранилища");
  await expect(log(page).getByText("Ответ без хранилища")).toBeVisible();

  if (page.viewportSize()!.width < 720) await page.getByRole("button", { name: "Назад к чатам" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page.getByRole("heading", { name: "Вход в чат MAX" })).toBeVisible();
});

test("после смены ключа можно войти заново, не потеряв переписку", async ({ page, api }) => {
  await login(page);
  await createChat(page);
  await send(page, "Останься");
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();

  api.token = "new-token";
  await page.getByRole("button", { name: "Войти заново" }).click();
  await expect(page.getByRole("heading", { name: "Вход в чат MAX" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await login(page, "new-token");
  await expect(page.getByRole("button", { name: /Останься/ })).toBeVisible();
});

test("вкладка со старым ключом не затирает историю вкладки с новым", async ({ page, api, context }) => {
  await login(page);
  await createChat(page);
  await send(page, "Из первой вкладки");
  await expect(log(page).getByRole("img", { name: "Отправлено" })).toBeVisible();
  api.token = "new-token";
  await expect(page.getByRole("button", { name: "Войти заново" })).toBeVisible();

  const second = await context.newPage();
  await login(second, "new-token");
  await expect(second.getByText("Чат открыт в другой вкладке")).toBeVisible();
  await page.getByRole("button", { name: "Войти заново" }).click();
  await expect(second.getByRole("button", { name: /Из первой вкладки/ })).toBeVisible();
});

test("если ответа на отправку нет, чат предупреждает, что сообщение могло дойти", async ({ page, context }) => {
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 30_000 ? 1000 : ms);
  });
  await context.route("**/sendMessage/**", () => {});
  await login(page);
  await createChat(page);
  await send(page, "Без ответа");
  await expect(log(page).getByText("GREEN-API не ответил вовремя, сообщение могло дойти")).toBeVisible();
});
