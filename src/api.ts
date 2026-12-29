export interface Credentials {
  idInstance: string;
  apiTokenInstance: string;
  apiUrl: string;
}

export interface InstanceSettings {
  typeInstance?: string;
  webhookUrl?: string;
  incomingWebhook?: string;
}

export interface Notification {
  receiptId: number;
  body: unknown;
}

export class ApiError extends Error {
  /** status = 0 — ответа не было: нет сети или истекло время ожидания. */
  constructor(
    readonly status: number,
    readonly details: string,
  ) {
    super(describeError(status, details));
    this.name = "ApiError";
  }

  /** Запрос ушёл, но ответа не дождались: сервер мог его выполнить. */
  get timedOut(): boolean {
    return isTimeout(this.status, this.details);
  }
}

const isTimeout = (status: number, details: string) => status === 0 && details.startsWith("TimeoutError");

function describeError(status: number, details: string): string {
  if (isTimeout(status, details)) return "GREEN-API не ответил вовремя";
  if (status === 0) return "Нет связи с GREEN-API. Проверьте интернет";
  if (status === 401) return "Неверный apiTokenInstance";
  if (status === 403) {
    return /suspend/i.test(details)
      ? "На аккаунте временное ограничение: писать можно только сохранённым контактам"
      : "Инстанс не найден. Проверьте idInstance";
  }
  if (status === 429) return "Слишком много запросов. Подождите немного и повторите";
  if (status === 466) return "Исчерпан лимит тарифа GREEN-API";
  if (status === 469 || /limit reached/i.test(details)) {
    return "Слишком много проверок номеров. Попробуйте через пару часов";
  }
  if (/expired/i.test(details)) return "Срок действия инстанса истёк. Продлите его в личном кабинете";
  if (/deleted/i.test(details)) return "Инстанс удалён";
  if (/webhook url is set/i.test(details)) return "Уведомления инстанса уходят на внешний адрес (webhookUrl)";
  if (/starting|not authorized/i.test(details)) {
    return "Инстанс запускается или не авторизован. Проверьте его в личном кабинете";
  }
  return `Ошибка GREEN-API (${status})`;
}

/** Адрес хоста по умолчанию: первые четыре цифры idInstance — номер пула. */
export function defaultApiUrl(idInstance: string): string {
  return `https://${idInstance.slice(0, 4)}.api.green-api.com`;
}

interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  suffix?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const RECEIVE_TIMEOUT_S = 20;

export class GreenApi {
  constructor(private readonly credentials: Credentials) {}

  async getState(): Promise<string> {
    const data = await this.request<{ stateInstance?: string }>("getStateInstance");
    return data?.stateInstance ?? "unknown";
  }

  async getSettings(): Promise<InstanceSettings> {
    return (await this.request<InstanceSettings>("getSettings")) ?? {};
  }

  /** Включает приём сообщений через HTTP API. Инстанс после этого перезапускается. */
  async enableReceiving(): Promise<void> {
    await this.request("setSettings", {
      method: "POST",
      body: {
        webhookUrl: "",
        incomingWebhook: "yes",
        outgoingWebhook: "yes",
        outgoingMessageWebhook: "yes",
        outgoingAPIMessageWebhook: "yes",
      },
    });
  }

  /** Возвращает chatId аккаунта или null, если на номере его нет. */
  async checkAccount(phone: string, signal: AbortSignal): Promise<string | null> {
    const data = await this.request<{ exist?: boolean; chatId?: string; status?: boolean; reason?: string }>(
      "checkAccount",
      { method: "POST", body: { phoneNumber: Number(phone) }, signal },
    );
    // Часть отказов приходит с кодом 200 и status: false.
    if (data?.status === false) throw new ApiError(400, data.reason ?? "");
    return data?.exist && data.chatId ? String(data.chatId) : null;
  }

  async sendMessage(chatId: string, message: string): Promise<string> {
    const data = await this.request<{ idMessage?: string }>("sendMessage", {
      method: "POST",
      body: { chatId, message },
    });
    if (!data?.idMessage) throw new ApiError(502, "no idMessage");
    return String(data.idMessage);
  }

  /** Ждёт уведомление до 20 секунд; null — очередь пуста. */
  async receiveNotification(signal: AbortSignal): Promise<Notification | null> {
    return this.request<Notification>("receiveNotification", {
      suffix: `?receiveTimeout=${RECEIVE_TIMEOUT_S}`,
      timeoutMs: (RECEIVE_TIMEOUT_S + 15) * 1000,
      signal,
    });
  }

  async deleteNotification(receiptId: number, signal: AbortSignal): Promise<void> {
    await this.request("deleteNotification", { method: "DELETE", suffix: `/${receiptId}`, signal });
  }

  private async request<T>(method: string, options: RequestOptions = {}): Promise<T | null> {
    const { idInstance, apiTokenInstance, apiUrl } = this.credentials;
    const url = `${apiUrl}/waInstance${idInstance}/${method}/${apiTokenInstance}${options.suffix ?? ""}`;
    const timeout = AbortSignal.timeout(options.timeoutMs ?? 30_000);

    let status: number;
    let ok: boolean;
    let text: string;
    try {
      const response = await fetch(url, {
        method: options.method ?? "GET",
        headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
      });
      ({ status, ok } = response);
      text = await response.text();
    } catch (error) {
      options.signal?.throwIfAborted();
      throw new ApiError(0, String(error));
    }

    if (!ok) throw new ApiError(status, text);
    if (!text) return null;
    try {
      return JSON.parse(text) as T | null;
    } catch {
      throw new ApiError(502, "invalid json");
    }
  }
}
