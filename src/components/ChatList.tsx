import type { Chat } from "../chats";
import { chatTitle, formatListTime } from "../format";
import { Avatar } from "./Avatar";
import { LogoutIcon, PlusIcon } from "./icons";
import { StatusMark } from "./StatusMark";

interface Props {
  chats: Chat[];
  activeId: string | null;
  onOpen: (chatId: string) => void;
  onCreate: () => void;
  onLogout: () => void;
}

export function ChatList({ chats, activeId, onOpen, onCreate, onLogout }: Props) {
  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      <header className="sidebar-header">
        <h1>Чаты</h1>
        <button className="icon-button" onClick={onLogout} aria-label="Выйти" title="Выйти">
          <LogoutIcon />
        </button>
        <button className="icon-button icon-button-primary" onClick={onCreate} aria-label="Новый чат" title="Новый чат">
          <PlusIcon />
        </button>
      </header>
      {sorted.length === 0 ? (
        <div className="sidebar-empty">
          <p className="muted">Здесь появятся ваши чаты</p>
          <button className="button" onClick={onCreate}>
            Новый чат
          </button>
        </div>
      ) : (
        <ul className="chat-list">
          {sorted.map((chat) => {
            const last = chat.messages.at(-1);
            return (
              <li key={chat.id}>
                <button
                  className="chat-item"
                  aria-current={chat.id === activeId ? "true" : undefined}
                  onClick={() => onOpen(chat.id)}
                >
                  <Avatar chat={chat} />
                  <span className="chat-item-title">{chatTitle(chat)}</span>
                  <span className="chat-item-time">
                    {last?.status && <StatusMark status={last.status} />}
                    {last && formatListTime(last.time)}
                  </span>
                  <span className="chat-item-text">{last?.text ?? "Сообщений пока нет"}</span>
                  {chat.unread > 0 && (
                    <span className="badge" aria-label={`Непрочитанных: ${chat.unread}`}>
                      {chat.unread}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
