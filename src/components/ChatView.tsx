import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Chat, Message } from "../chats";
import { chatTitle, formatDay, formatTime, isSameDay } from "../format";
import { formatPhone } from "../phone";
import { Avatar } from "./Avatar";
import { BackIcon, SendIcon } from "./icons";
import { StatusMark } from "./StatusMark";

const MAX_LENGTH = 4000;
const NEAR_BOTTOM_PX = 120;

interface Props {
  chat: Chat;
  /** Поверх чата открыто окно: фокус вернётся в поле ввода, когда оно закроется. */
  covered: boolean;
  initialDraft: string;
  onDraft: (text: string) => void;
  onBack: () => void;
  onSend: (text: string) => void;
  onRetry: (key: string) => void;
}

export function ChatView({ chat, covered, initialDraft, onDraft, onBack, onSend, onRetry }: Props) {
  const title = chatTitle(chat);
  const phone = chat.phone && formatPhone(chat.phone);

  return (
    <>
      <header className="chat-header">
        <button className="icon-button" onClick={onBack} aria-label="Назад к чатам">
          <BackIcon />
        </button>
        <Avatar chat={chat} small />
        <div className="chat-header-text">
          <h2>{title}</h2>
          {phone && phone !== title && <p className="muted">{phone}</p>}
        </div>
      </header>
      <MessageList messages={chat.messages} onRetry={onRetry} />
      <Composer covered={covered} initialDraft={initialDraft} onDraft={onDraft} onSend={onSend} />
    </>
  );
}

function MessageList({ messages, onRetry }: { messages: Message[]; onRetry: (key: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const last = messages.at(-1);

  const shownKey = useRef<string>(undefined);

  // Новое своё сообщение прокручивает вниз всегда. Чужое, а также строка с ошибкой
  // под последним сообщением — только если читатель и так внизу.
  useLayoutEffect(() => {
    const ownNew = last?.direction === "out" && last.key !== shownKey.current;
    shownKey.current = last?.key;
    if (list.current && (atBottom.current || ownNew)) list.current.scrollTop = list.current.scrollHeight;
  }, [last?.key, last?.direction, last?.status]);

  // Клавиатура телефона или выросшее поле ввода не должны закрывать последнее сообщение.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className="messages"
      role="log"
      aria-label="Сообщения"
      tabIndex={0}
      ref={list}
      onScroll={(e) => {
        const el = e.currentTarget;
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
      }}
    >
      {messages.length === 0 && (
        <div className="empty-card">
          <strong>Сообщений пока нет</strong>
          <p>Напишите первое сообщение</p>
        </div>
      )}
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const newDay = !previous || !isSameDay(previous.time, message.time);
        const stacked = !newDay && previous.direction === message.direction;
        return (
          <Fragment key={message.key}>
            {newDay && <div className="pill day">{formatDay(message.time)}</div>}
            <div className={`message message-${message.direction}${stacked ? " stacked" : ""}`}>
              <div className="bubble">
                {message.text}
                <span className="meta">
                  {formatTime(message.time)}
                  {message.status && <StatusMark status={message.status} />}
                </span>
              </div>
              {message.status === "failed" && (
                <div className="message-error">
                  {message.error}
                  <button onClick={() => onRetry(message.key)}>Повторить</button>
                </div>
              )}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

function Composer({
  covered,
  initialDraft,
  onDraft,
  onSend,
}: Pick<Props, "covered" | "initialDraft" | "onDraft" | "onSend">) {
  const [text, setText] = useState(initialDraft);
  const input = useRef<HTMLTextAreaElement>(null);
  const value = text.trim();
  const tooLong = value.length > MAX_LENGTH;

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    if (!covered) input.current?.focus();
  }, [covered]);

  function change(next: string) {
    setText(next);
    onDraft(next);
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!value || tooLong) return;
    onSend(value);
    change("");
    input.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    // isComposing: Enter подтверждает слово в раскладках с составным вводом, а не отправляет сообщение.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        ref={input}
        rows={1}
        placeholder="Сообщение"
        aria-label="Сообщение"
        aria-invalid={tooLong}
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {value.length > MAX_LENGTH - 200 && (
        <span className={tooLong ? "counter error" : "counter"} role="status">
          {MAX_LENGTH - value.length}
        </span>
      )}
      <button className="icon-button icon-button-primary" disabled={!value || tooLong} aria-label="Отправить">
        <SendIcon />
      </button>
    </form>
  );
}
