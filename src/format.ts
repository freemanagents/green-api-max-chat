import type { Chat } from "./chats";
import { formatPhone } from "./phone";

const time = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long" });
const dayWithYear = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const shortDay = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short" });

export const formatTime = (ms: number) => time.format(ms);

export const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export function formatDay(ms: number, now = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(ms, now.getTime())) return "Сегодня";
  if (isSameDay(ms, yesterday.getTime())) return "Вчера";
  return (new Date(ms).getFullYear() === now.getFullYear() ? day : dayWithYear).format(ms);
}

export const formatListTime = (ms: number) => (isSameDay(ms, Date.now()) ? time : shortDay).format(ms);

export const chatTitle = (chat: Chat) => chat.name || (chat.phone ? formatPhone(chat.phone) : `Чат ${chat.id}`);
