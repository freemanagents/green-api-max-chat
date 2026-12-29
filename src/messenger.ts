import { ApiError, GreenApi, type Credentials } from "./api";
import { chatsReducer, emptyState, type ChatsAction, type ChatsState } from "./chats";
import { parseNotification } from "./notifications";
import { clearChats, clearCredentials, loadChats, saveChats } from "./storage";

export type Connection =
  | { kind: "connecting" }
  | { kind: "online" }
  | { kind: "retrying"; reason: string }
  | { kind: "stopped"; reason: string }
  | { kind: "otherTab" };

export type Receiving = "unknown" | "on" | "off" | "webhook" | "enabling" | "restarting";

export interface Snapshot extends ChatsState {
  connection: Connection;
  receiving: Receiving;
  typeInstance: string;
}

const MAX_BACKOFF_MS = 30_000;
/** Новые настройки инстанса вступают в силу в течение пяти минут. */
const SETTINGS_APPLY_MS = 5 * 60_000;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });

const aborted = (signal: AbortSignal) =>
  new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Неизвестная ошибка");

/** Состояние переписки одного инстанса: очередь уведомлений, отправка, сохранение истории. */
export class Messenger {
  private snapshot: Snapshot;
  private readonly listeners = new Set<() => void>();
  private readonly api: GreenApi;
  private controller: AbortController | null = null;
  private sendQueue: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(readonly credentials: Credentials) {
    this.api = new GreenApi(credentials);
    this.snapshot = {
      ...emptyState,
      chats: loadChats(credentials.idInstance),
      connection: { kind: "connecting" },
      receiving: "unknown",
      typeInstance: "v3",
    };
  }

  readonly getSnapshot = () => this.snapshot;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Запускает получение сообщений, возвращает функцию остановки. */
  start(): () => void {
    const controller = new AbortController();
    this.controller = controller;
    void this.run(controller.signal);
    return () => controller.abort();
  }

  /** Выход: останавливает обмен и стирает с устройства ключ, а если не просят сохранить, то и историю. */
  logout({ keepHistory }: { keepHistory: boolean }): void {
    this.disposed = true;
    this.controller?.abort();
    clearCredentials();
    if (!keepHistory) clearChats(this.credentials.idInstance);
  }

  open(chatId: string | null): void {
    this.dispatch({ type: "open", chatId });
  }

  markSeen(): void {
    this.dispatch({ type: "seen" });
  }

  /** Открывает чат по номеру. Повторно номер не проверяется: число проверок ограничено тарифом. */
  async createChat(phone: string, signal: AbortSignal): Promise<void> {
    const existing = this.snapshot.chats.find((chat) => chat.phone === phone);
    if (existing) return this.open(existing.id);
    // Ответы приходят с внутренним chatId, а не с номером, поэтому сначала узнаём его.
    const chatId = await this.api.checkAccount(phone, signal);
    if (!chatId) throw new Error("На этом номере нет аккаунта");
    this.dispatch({ type: "create", chatId, phone, time: Date.now() });
  }

  send(chatId: string, text: string): void {
    const key = crypto.randomUUID();
    this.dispatch({ type: "sending", chatId, key, text, time: Date.now() });
    this.enqueue(chatId, key, text);
  }

  retry(chatId: string, key: string): void {
    const message = this.snapshot.chats.find((c) => c.id === chatId)?.messages.find((m) => m.key === key);
    if (message?.status !== "failed") return;
    this.dispatch({ type: "resending", chatId, key });
    this.enqueue(chatId, key, message.text);
  }

  async enableReceiving(): Promise<void> {
    const previous = this.snapshot.receiving;
    this.patch({ receiving: "enabling" });
    try {
      await this.api.enableReceiving();
      this.patch({ receiving: "restarting" });
      setTimeout(() => this.receivingConfirmed(), SETTINGS_APPLY_MS);
    } catch (error) {
      this.patch({ receiving: previous });
      throw error;
    }
  }

  private receivingConfirmed(): void {
    if (this.snapshot.receiving === "restarting") this.patch({ receiving: "on" });
  }

  /** Сообщения уходят строго по одному, иначе быстрые отправки могли бы поменяться местами. */
  private enqueue(chatId: string, key: string, text: string): void {
    this.sendQueue = this.sendQueue.then(async () => {
      if (this.disposed) return;
      try {
        const idMessage = await this.api.sendMessage(chatId, text);
        this.dispatch({ type: "sent", chatId, key, idMessage });
      } catch (error) {
        const mayBeSent = error instanceof ApiError && error.timedOut;
        const text = errorText(error) + (mayBeSent ? ", сообщение могло дойти" : "");
        this.dispatch({ type: "sendFailed", chatId, key, error: text });
      }
    });
  }

  private async run(signal: AbortSignal): Promise<void> {
    if (!navigator.locks) return this.poll(signal);
    // Очередь уведомлений одна на инстанс: две вкладки забирали бы сообщения друг у друга.
    const timer = setTimeout(() => {
      if (!signal.aborted) this.patch({ connection: { kind: "otherTab" } });
    }, 700);
    try {
      await navigator.locks.request(`max-chat:${this.credentials.idInstance}`, { signal }, () => {
        clearTimeout(timer);
        // Пока ждали, другая вкладка могла дописать историю.
        if (this.snapshot.connection.kind === "otherTab") {
          this.patch({ chats: loadChats(this.credentials.idInstance), connection: { kind: "connecting" } });
        }
        return this.poll(signal);
      });
    } catch {
      clearTimeout(timer);
      // Браузер запретил блокировки (обычно вместе с хранилищем): работаем без защиты от второй вкладки.
      if (!signal.aborted) await this.poll(signal);
    } finally {
      clearTimeout(timer);
    }
  }

  private async poll(signal: AbortSignal): Promise<void> {
    void this.loadSettings(signal);
    let failures = 0;
    while (!signal.aborted) {
      try {
        const notification = await this.api.receiveNotification(signal);
        if (signal.aborted) return;
        this.patch({ connection: { kind: "online" } });
        if (!notification) {
          failures = 0;
          continue;
        }

        const event = parseNotification(notification.body);
        // История сохраняется внутри dispatch, то есть до удаления уведомления из очереди.
        if (event) this.dispatch({ type: "event", event, visible: document.visibilityState === "visible" });
        if (event?.type === "message" && event.direction === "in") this.receivingConfirmed();
        await this.api.deleteNotification(notification.receiptId, signal);
        // Только здесь: иначе при сбоях удаления пауза между попытками не росла бы.
        failures = 0;
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          this.patch({ connection: { kind: "stopped", reason: error.message } });
          // Блокировка держится до выхода: иначе эта вкладка могла бы затереть историю той, что вошла с новым ключом.
          return aborted(signal);
        }
        this.patch({ connection: { kind: "retrying", reason: errorText(error) } });
        await sleep(Math.min(1000 * 2 ** failures++, MAX_BACKOFF_MS), signal);
      }
    }
  }

  /** Повторяет запрос до успеха: без настроек не видно, что приём выключен, и неизвестен тип мессенджера. */
  private async loadSettings(signal: AbortSignal): Promise<void> {
    for (let failures = 0; !signal.aborted; failures++) {
      try {
        const settings = await this.api.getSettings();
        if (signal.aborted) return;
        this.patch({
          typeInstance: settings.typeInstance ?? "v3",
          receiving: settings.webhookUrl ? "webhook" : settings.incomingWebhook === "no" ? "off" : "on",
        });
        return;
      } catch (error) {
        // О проблемах со связью и доступом сообщает опрос очереди.
        if (error instanceof ApiError && error.status === 401) return;
        await sleep(Math.min(2000 * 2 ** failures, MAX_BACKOFF_MS), signal);
      }
    }
  }

  private dispatch(action: ChatsAction): void {
    if (this.disposed) return;
    const { chats, activeId, earlyStatuses } = chatsReducer(this.snapshot, action);
    if (chats !== this.snapshot.chats) {
      try {
        saveChats(this.credentials.idInstance, chats);
      } catch {
        // Хранилище переполнено или запрещено: переписка продолжит работать до закрытия вкладки.
      }
    }
    this.patch({ chats, activeId, earlyStatuses });
  }

  private patch(part: Partial<Snapshot>): void {
    this.snapshot = { ...this.snapshot, ...part };
    this.listeners.forEach((listener) => listener());
  }
}
