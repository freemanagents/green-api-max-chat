import type { ChatEvent, DeliveryStatus } from "./notifications";

export interface Message {
  /** Локальный ключ: у исходящего он появляется раньше, чем idMessage от сервера. */
  key: string;
  idMessage?: string;
  direction: "in" | "out";
  text: string;
  time: number;
  status?: "sending" | DeliveryStatus;
  error?: string;
}

export interface Chat {
  id: string;
  name: string;
  phone: string;
  messages: Message[];
  unread: number;
  /** Время последнего события, по нему сортируется список. */
  updatedAt: number;
}

export interface ChatsState {
  chats: Chat[];
  activeId: string | null;
  /** Статусы, обогнавшие ответ sendMessage: применяются, как только станет известен idMessage. */
  earlyStatuses: Record<string, { status: DeliveryStatus; error?: string }>;
}

export type ChatsAction =
  | { type: "open"; chatId: string | null }
  | { type: "create"; chatId: string; phone: string; time: number }
  | { type: "sending"; chatId: string; key: string; text: string; time: number }
  | { type: "resending"; chatId: string; key: string }
  | { type: "sent"; chatId: string; key: string; idMessage: string }
  | { type: "sendFailed"; chatId: string; key: string; error: string }
  | { type: "event"; event: ChatEvent; visible: boolean }
  | { type: "seen" };

export const emptyState: ChatsState = { chats: [], activeId: null, earlyStatuses: {} };

const MAX_MESSAGES = 500;
const RANK = { sending: 0, sent: 1, failed: 2, delivered: 3, read: 4 } as const;

/** Статусы могут прийти не по порядку: «доставлено» после «прочитано» игнорируется. */
function applyStatus(message: Message, status: DeliveryStatus, error?: string): Message {
  if (RANK[status] < RANK[message.status ?? "sending"]) return message;
  return { ...message, status, error };
}

function updateChat(state: ChatsState, chatId: string, update: (chat: Chat) => Chat): ChatsState {
  return { ...state, chats: state.chats.map((chat) => (chat.id === chatId ? update(chat) : chat)) };
}

function updateMessage(state: ChatsState, chatId: string, key: string, update: (m: Message) => Message): ChatsState {
  return updateChat(state, chatId, (chat) => ({
    ...chat,
    messages: chat.messages.map((message) => (message.key === key ? update(message) : message)),
  }));
}

function append(chat: Chat, message: Message): Chat {
  return {
    ...chat,
    messages: [...chat.messages, message].slice(-MAX_MESSAGES),
    updatedAt: Math.max(chat.updatedAt, message.time),
  };
}

export function chatsReducer(state: ChatsState, action: ChatsAction): ChatsState {
  switch (action.type) {
    case "open": {
      const next = { ...state, activeId: action.chatId };
      return action.chatId ? updateChat(next, action.chatId, (chat) => ({ ...chat, unread: 0 })) : next;
    }

    case "seen":
      if (!state.chats.some((chat) => chat.id === state.activeId && chat.unread > 0)) return state;
      return updateChat(state, state.activeId!, (chat) => ({ ...chat, unread: 0 }));

    case "create": {
      const exists = state.chats.some((chat) => chat.id === action.chatId);
      const next = exists
        ? updateChat(state, action.chatId, (chat) => ({ ...chat, phone: action.phone }))
        : {
            ...state,
            chats: [
              ...state.chats,
              { id: action.chatId, name: "", phone: action.phone, messages: [], unread: 0, updatedAt: action.time },
            ],
          };
      return chatsReducer(next, { type: "open", chatId: action.chatId });
    }

    case "sending":
      return updateChat(state, action.chatId, (chat) =>
        append(chat, {
          key: action.key,
          direction: "out",
          text: action.text,
          time: action.time,
          status: "sending",
        }),
      );

    case "resending":
      return updateMessage(state, action.chatId, action.key, (message) => ({
        ...message,
        idMessage: undefined,
        status: "sending",
        error: undefined,
      }));

    case "sent": {
      const { [action.idMessage]: early, ...earlyStatuses } = state.earlyStatuses;
      return updateMessage({ ...state, earlyStatuses }, action.chatId, action.key, (message) => {
        const sent: Message = { ...message, idMessage: action.idMessage, status: "sent" };
        return early ? applyStatus(sent, early.status, early.error) : sent;
      });
    }

    case "sendFailed":
      return updateMessage(state, action.chatId, action.key, (message) => ({
        ...message,
        status: "failed",
        error: action.error,
      }));

    case "event":
      return action.event.type === "status"
        ? applyStatusEvent(state, action.event)
        : applyMessageEvent(state, action.event, action.visible);
  }
}

function applyStatusEvent(state: ChatsState, event: Extract<ChatEvent, { type: "status" }>): ChatsState {
  for (const chat of state.chats) {
    const message = chat.messages.find((m) => m.direction === "out" && m.idMessage === event.idMessage);
    if (message) return updateMessage(state, chat.id, message.key, (m) => applyStatus(m, event.status, event.error));
  }
  const isSending = state.chats.some((chat) => chat.messages.some((m) => m.status === "sending"));
  if (!isSending) return state;
  const early = state.earlyStatuses[event.idMessage];
  if (early && RANK[event.status] < RANK[early.status]) return state;
  return {
    ...state,
    earlyStatuses: { ...state.earlyStatuses, [event.idMessage]: { status: event.status, error: event.error } },
  };
}

function applyMessageEvent(
  state: ChatsState,
  event: Extract<ChatEvent, { type: "message" }>,
  visible: boolean,
): ChatsState {
  const existing = state.chats.find((chat) => chat.id === event.chatId);
  // Уведомление приходит повторно, если его не удалось удалить из очереди.
  if (existing?.messages.some((message) => message.idMessage === event.idMessage)) return state;

  const chat: Chat = existing ?? {
    id: event.chatId,
    name: "",
    phone: "",
    messages: [],
    unread: 0,
    updatedAt: event.time,
  };
  // Ответ с телефона означает, что чат там уже прочитан.
  const seen = event.direction === "out" || (visible && state.activeId === event.chatId);
  const updated: Chat = {
    ...append(chat, {
      key: event.idMessage,
      idMessage: event.idMessage,
      direction: event.direction,
      text: event.text,
      time: event.time,
      ...(event.direction === "out" ? { status: "sent" as const } : {}),
    }),
    name: event.chatName || chat.name,
    phone: chat.phone || event.phone,
    unread: seen ? 0 : chat.unread + 1,
  };
  return {
    ...state,
    chats: existing ? state.chats.map((c) => (c.id === chat.id ? updated : c)) : [...state.chats, updated],
  };
}
