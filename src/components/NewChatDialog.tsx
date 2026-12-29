import { useEffect, useRef, useState, type FormEvent } from "react";
import { normalizePhone, validatePhone } from "../phone";

interface Props {
  typeInstance: string;
  onCreate: (phone: string, signal: AbortSignal) => Promise<void>;
  onClose: () => void;
}

export function NewChatDialog({ typeInstance, onCreate, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => {
      // Окно закрыли во время проверки номера: чат открывать уже не нужно.
      request.current?.abort();
      el?.close();
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const phone = normalizePhone(input);
    const invalid = validatePhone(phone, typeInstance);
    if (invalid) return setError(invalid);
    setError("");
    setPending(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      await onCreate(phone, controller.signal);
      onClose();
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : "Не удалось создать чат");
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-chat-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="new-chat-title">Новый чат</h2>
        <label>
          Номер телефона получателя
          <input
            type="tel"
            autoFocus
            autoComplete="off"
            placeholder="+7 999 123-45-67"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Отмена
          </button>
          <button className="button" disabled={pending}>
            {pending ? "Проверяем…" : "Создать"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
