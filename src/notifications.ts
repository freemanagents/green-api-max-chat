export type DeliveryStatus = "sent" | "delivered" | "read" | "failed";

export type ChatEvent =
  | {
      type: "message";
      direction: "in" | "out";
      chatId: string;
      chatName: string;
      phone: string;
      idMessage: string;
      text: string;
      time: number;
    }
  | { type: "status"; idMessage: string; status: DeliveryStatus; error?: string };

interface RawBody {
  typeWebhook?: string;
  timestamp?: number;
  idMessage?: string;
  status?: string;
  senderData?: {
    chatId?: string | number;
    chatName?: string;
    chatType?: string;
    senderName?: string;
    senderPhoneNumber?: number;
  };
  messageData?: {
    typeMessage?: string;
    textMessageData?: { textMessage?: string };
    extendedTextMessageData?: { text?: string };
  };
}

const FAILURES: Record<string, string> = {
  failed: "Не удалось отправить",
  noAccount: "На этом номере нет аккаунта",
  notInGroup: "Вы не участник группы",
  suspended: "Аккаунт временно ограничен",
};

/**
 * Переводит уведомление GREEN-API в событие чата.
 * null — уведомление к текстовой переписке не относится (файл, реакция, звонок, группа, канал).
 */
export function parseNotification(raw: unknown): ChatEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as RawBody;

  if (body.typeWebhook === "outgoingMessageStatus") {
    if (!body.idMessage || !body.status) return null;
    const idMessage = String(body.idMessage);
    if (body.status === "sent" || body.status === "delivered" || body.status === "read") {
      return { type: "status", idMessage, status: body.status };
    }
    const error = FAILURES[body.status];
    return error ? { type: "status", idMessage, status: "failed", error } : null;
  }

  const incoming = body.typeWebhook === "incomingMessageReceived";
  // Сообщение, отправленное с телефона: без него переписка была бы неполной.
  if (!incoming && body.typeWebhook !== "outgoingMessageReceived") return null;

  // Эмодзи реакции лежит в том же поле, что и текст со ссылкой.
  if (body.messageData?.typeMessage === "reactionMessage") return null;

  const sender = body.senderData;
  // Текст со ссылкой приходит в extendedTextMessageData.
  const text = body.messageData?.textMessageData?.textMessage ?? body.messageData?.extendedTextMessageData?.text;
  if (!sender?.chatId || !body.idMessage || !text) return null;

  const chatId = String(sender.chatId);
  const personal = sender.chatType ? sender.chatType === "user" : !chatId.startsWith("-") && !chatId.endsWith("@g.us");
  if (!personal) return null;

  return {
    type: "message",
    direction: incoming ? "in" : "out",
    chatId,
    chatName: sender.chatName || (incoming ? sender.senderName : "") || "",
    // В исходящем senderPhoneNumber — это наш собственный номер.
    phone: incoming && sender.senderPhoneNumber ? String(sender.senderPhoneNumber) : "",
    idMessage: String(body.idMessage),
    text,
    time: (body.timestamp ?? Date.now() / 1000) * 1000,
  };
}
