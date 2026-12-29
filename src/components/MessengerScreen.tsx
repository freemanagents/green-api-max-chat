import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Messenger } from "../messenger";
import { ChatList } from "./ChatList";
import { ChatView } from "./ChatView";
import { NewChatDialog } from "./NewChatDialog";
import { StatusBanner } from "./StatusBanner";

interface Props {
  messenger: Messenger;
  onLogout: (keepHistory: boolean) => void;
}

export function MessengerScreen({ messenger, onLogout }: Props) {
  const state = useSyncExternalStore(messenger.subscribe, messenger.getSnapshot);
  const [creating, setCreating] = useState(false);
  const drafts = useRef(new Map<string, string>());

  useEffect(() => messenger.start(), [messenger]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") messenger.markSeen();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [messenger]);

  const unread = state.chats.reduce((sum, chat) => sum + chat.unread, 0);
  useEffect(() => {
    const title = document.title;
    if (unread) document.title = `(${unread}) ${title}`;
    return () => {
      document.title = title;
    };
  }, [unread]);

  if (state.connection.kind === "otherTab") {
    return (
      <main className="login wallpaper">
        <div className="login-card">
          <h1>Чат открыт в другой вкладке</h1>
          <p className="muted">Закройте её, и переписка продолжится здесь.</p>
        </div>
      </main>
    );
  }

  const active = state.chats.find((chat) => chat.id === state.activeId);

  function confirmLogout() {
    if (window.confirm("Выйти? История переписки на этом устройстве будет удалена.")) onLogout(false);
  }

  return (
    <main className={active ? "messenger has-active" : "messenger"}>
      <aside className="sidebar">
        <ChatList
          chats={state.chats}
          activeId={state.activeId}
          onOpen={(id) => messenger.open(id)}
          onCreate={() => setCreating(true)}
          onLogout={confirmLogout}
        />
      </aside>
      <section className="conversation wallpaper">
        <StatusBanner
          connection={state.connection}
          receiving={state.receiving}
          onEnable={() => messenger.enableReceiving()}
          onRelogin={() => onLogout(true)}
        />
        {active ? (
          <ChatView
            key={active.id}
            chat={active}
            covered={creating}
            initialDraft={drafts.current.get(active.id) ?? ""}
            onDraft={(text) => drafts.current.set(active.id, text)}
            onBack={() => messenger.open(null)}
            onSend={(text) => messenger.send(active.id, text)}
            onRetry={(key) => messenger.retry(active.id, key)}
          />
        ) : (
          <p className="pill placeholder">Выберите чат или создайте новый</p>
        )}
      </section>
      {creating && (
        <NewChatDialog
          typeInstance={state.typeInstance}
          onCreate={(phone, signal) => messenger.createChat(phone, signal)}
          onClose={() => setCreating(false)}
        />
      )}
    </main>
  );
}
