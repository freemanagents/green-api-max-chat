import type { Credentials } from "./api";
import type { Chat } from "./chats";

// Ключ доступа живёт до закрытия вкладки, история — на устройстве:
// полученные уведомления удаляются из очереди, взять их второй раз негде.
const CREDENTIALS_KEY = "max-chat:credentials";
const chatsKey = (idInstance: string) => `max-chat:chats:${idInstance}`;

// Если браузер запрещает хранилище, ошибку даёт уже само обращение к window.localStorage,
// поэтому оно передаётся функцией и выполняется внутри try.
function read<T>(storage: () => Storage, key: string): T | null {
  try {
    return JSON.parse(storage().getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function remove(storage: () => Storage, key: string): void {
  try {
    storage().removeItem(key);
  } catch {
    // Хранилище запрещено — стирать нечего.
  }
}

export const loadCredentials = () => read<Credentials>(() => sessionStorage, CREDENTIALS_KEY);

export function saveCredentials(credentials: Credentials): void {
  try {
    sessionStorage.setItem(CREDENTIALS_KEY, JSON.stringify(credentials));
  } catch {
    // Без хранилища чат работает, но после перезагрузки попросит войти снова.
  }
}

export function loadChats(idInstance: string): Chat[] {
  const chats = read<Chat[]>(() => localStorage, chatsKey(idInstance));
  if (!Array.isArray(chats)) return [];
  return chats.map((chat) => ({
    ...chat,
    // Вкладку закрыли во время отправки: ответа сервера мы уже не узнаем.
    messages: chat.messages.map((message) =>
      message.status === "sending"
        ? { ...message, status: "failed" as const, error: "Отправка прервана, сообщение могло дойти" }
        : message,
    ),
  }));
}

export function saveChats(idInstance: string, chats: Chat[]): void {
  localStorage.setItem(chatsKey(idInstance), JSON.stringify(chats));
}

export const clearCredentials = () => remove(() => sessionStorage, CREDENTIALS_KEY);

export const clearChats = (idInstance: string) => remove(() => localStorage, chatsKey(idInstance));
