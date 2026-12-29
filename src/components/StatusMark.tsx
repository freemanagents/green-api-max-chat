import type { Message } from "../chats";

const LABELS = {
  sending: "Отправляется",
  sent: "Отправлено",
  delivered: "Доставлено",
  read: "Прочитано",
  failed: "Не отправлено",
};

const PATHS = {
  sending: "M8 4.500V8l2.200 1.500M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
  sent: "m3 8.500 3.200 3.200L13 4.800",
  delivered: "m3 8.500 3.200 3.200L13 4.800",
  read: "m1 8.500 3.200 3.200L11 4.800M8 11.200l.6.5L15.300 4.800",
  failed: "M8 4.500v4M8 11v.2M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
};

export function StatusMark({ status }: { status: NonNullable<Message["status"]> }) {
  return (
    <svg className={`status status-${status}`} viewBox="0 0 16 16" role="img" aria-label={LABELS[status]}>
      <title>{LABELS[status]}</title>
      <path d={PATHS[status]} />
    </svg>
  );
}
