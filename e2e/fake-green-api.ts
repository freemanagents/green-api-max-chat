import type { BrowserContext, Route } from "@playwright/test";

export const ID = "3100000001";
export const TOKEN = "test-token";

/** Имитация GREEN-API с настоящей очередью: уведомление отдаётся, пока его не удалят. */
export class FakeGreenApi {
  state = "authorized";
  token = TOKEN;
  settings: Record<string, string> = { typeInstance: "v3", webhookUrl: "", incomingWebhook: "yes" };
  accounts: Record<string, string> = { "79991234567": "10000000" };
  sent: { chatId: string; message: string }[] = [];
  checks = 0;
  checkDelayMs = 0;
  sendError: { status: number; body: string } | null = null;
  /** Сколько следующих удалений завершатся ошибкой. */
  failDeletes = 0;
  /** Сколько следующих getSettings получат отказ по частоте запросов. */
  failSettings = 0;
  readonly queue: { receiptId: number; body: Record<string, unknown> }[] = [];
  private receipt = 1;

  async install(context: BrowserContext): Promise<void> {
    await context.route("https://*.green-api.com/**", (route) => this.handle(route));
  }

  push(body: Record<string, unknown>): void {
    this.queue.push({ receiptId: this.receipt++, body });
  }

  incoming(text: string, chatId = "10000000", name = "Анна Петрова"): void {
    this.push({
      typeWebhook: "incomingMessageReceived",
      timestamp: Math.floor(Date.now() / 1000),
      idMessage: `in-${this.receipt}`,
      senderData: { chatId, chatName: name, chatType: "user", sender: chatId, senderName: name },
      messageData: { typeMessage: "textMessage", textMessageData: { textMessage: text } },
    });
  }

  status(index: number, status: string): void {
    this.push({ typeWebhook: "outgoingMessageStatus", chatId: "10000000", idMessage: `out-${index}`, status });
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const [, instance, method, token, receiptId] = new URL(request.url()).pathname.split("/");
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, json: body, headers: { "Access-Control-Allow-Origin": "*" } }).catch(() => {});

    if (instance !== `waInstance${ID}`) return json("", 403);
    if (token !== this.token) return json("", 401);

    switch (method) {
      case "getStateInstance":
        return json({ stateInstance: this.state });
      case "getSettings":
        if (this.failSettings > 0) {
          this.failSettings--;
          return json("", 429);
        }
        return json(this.settings);
      case "setSettings":
        Object.assign(this.settings, request.postDataJSON());
        return json({ saveSettings: true });
      case "checkAccount": {
        this.checks++;
        if (this.checkDelayMs) await new Promise((r) => setTimeout(r, this.checkDelayMs));
        const chatId = this.accounts[String(request.postDataJSON().phoneNumber)] ?? "";
        return json({ exist: Boolean(chatId), chatId });
      }
      case "sendMessage":
        if (this.sendError) return json(this.sendError.body, this.sendError.status);
        this.sent.push(request.postDataJSON());
        return json({ idMessage: `out-${this.sent.length}` });
      case "receiveNotification":
        for (let i = 0; i < 10 && !this.queue.length; i++) await new Promise((r) => setTimeout(r, 50));
        return json(this.queue[0] ?? null);
      case "deleteNotification": {
        if (this.failDeletes > 0) {
          this.failDeletes--;
          return json("", 502);
        }
        const index = this.queue.findIndex((item) => item.receiptId === Number(receiptId));
        if (index >= 0) this.queue.splice(index, 1);
        return json({ result: index >= 0 });
      }
      default:
        return json("", 404);
    }
  }
}
