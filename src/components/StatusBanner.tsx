import { useState } from "react";
import type { Connection, Receiving } from "../messenger";

interface Props {
  connection: Connection;
  receiving: Receiving;
  onEnable: () => Promise<void>;
  /** Вернуться ко входу, не стирая историю. */
  onRelogin: () => void;
}

export function StatusBanner({ connection, receiving, onEnable, onRelogin }: Props) {
  const [error, setError] = useState("");

  if (connection.kind === "stopped") {
    return (
      <div className="banner banner-error" role="alert">
        <span>{connection.reason}. Сообщения больше не приходят.</span>
        <button className="button button-small" onClick={onRelogin}>
          Войти заново
        </button>
      </div>
    );
  }
  if (receiving === "restarting") {
    return (
      <div className="banner" role="status">
        Приём сообщений включён. Инстанс перезапускается, это займёт до 5 минут.
      </div>
    );
  }
  if (receiving === "off" || receiving === "webhook" || receiving === "enabling") {
    return (
      <div className="banner" role="status">
        <span>
          {receiving === "enabling"
            ? "Включаем приём сообщений…"
            : receiving === "webhook"
              ? "Уведомления инстанса уходят на внешний адрес, ответы сюда не придут. Если переключить приём на этот чат, адрес будет очищен."
              : "В настройках инстанса выключен приём сообщений: ответы сюда не придут."}
          {error && <span className="error"> {error}</span>}
        </span>
        <button
          className="button button-small"
          disabled={receiving === "enabling"}
          onClick={() => {
            setError("");
            onEnable().catch((e: Error) => setError(e.message));
          }}
        >
          {receiving === "webhook" ? "Переключить" : "Включить"}
        </button>
      </div>
    );
  }
  if (connection.kind === "retrying") {
    return (
      <div className="banner" role="status">
        {connection.reason}. Переподключаемся…
      </div>
    );
  }
  return null;
}
