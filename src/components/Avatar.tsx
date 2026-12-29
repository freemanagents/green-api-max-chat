import type { Chat } from "../chats";

const COLORS = ["malachite", "sky", "lilac", "orchid", "tangerine"];

export function Avatar({ chat, small = false }: { chat: Chat; small?: boolean }) {
  const hash = [...chat.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const initials = chat.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join("")
    .toUpperCase();
  return (
    <span className={`avatar avatar-${COLORS[hash % COLORS.length]}${small ? " avatar-small" : ""}`} aria-hidden="true">
      {initials || chat.phone.slice(-2) || "?"}
    </span>
  );
}
