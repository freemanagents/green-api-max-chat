import { useState, type FormEvent } from "react";
import { defaultApiUrl, GreenApi, type Credentials } from "../api";

const STATE_ERRORS: Record<string, string> = {
  notAuthorized: "Инстанс не авторизован. Войдите в аккаунт MAX в личном кабинете GREEN-API",
  pendingPassword: "Инстанс ждёт пароль двухфакторной аутентификации. Завершите вход в личном кабинете",
  blocked: "Аккаунт заблокирован",
  starting: "Инстанс запускается. Повторите через пару минут",
};

/** Пустая строка — адрес не задан; null — адрес неверный. */
function parseApiUrl(value: string): string | null {
  if (!value.trim()) return "";
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function LoginScreen({ onLogin }: { onLogin: (credentials: Credentials) => void }) {
  const [idInstance, setIdInstance] = useState("");
  const [token, setToken] = useState("");
  const [apiUrl, setApiUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const id = idInstance.trim();
    const apiTokenInstance = token.trim();
    const customUrl = parseApiUrl(apiUrl);
    if (!/^\d{6,}$/.test(id)) return setError("idInstance состоит только из цифр");
    if (!/^[\w-]+$/.test(apiTokenInstance)) return setError("Введите apiTokenInstance без пробелов");
    if (customUrl === null) return setError("apiUrl должен начинаться с https://");

    const credentials = { idInstance: id, apiTokenInstance, apiUrl: customUrl || defaultApiUrl(id) };
    setError("");
    setPending(true);
    try {
      const state = await new GreenApi(credentials).getState();
      // suspended — временное ограничение, переписываться с контактами при нём можно.
      if (state === "authorized" || state === "suspended") return onLogin(credentials);
      setError(STATE_ERRORS[state] ?? `Инстанс недоступен (${state})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось войти");
    }
    setPending(false);
  }

  return (
    <main className="login wallpaper">
      <form className="login-card" onSubmit={submit} noValidate>
        <h1>Вход в чат MAX</h1>
        <p className="muted">
          Данные инстанса — в{" "}
          <a href="https://console.green-api.com" target="_blank" rel="noreferrer">
            личном кабинете GREEN-API
          </a>
        </p>
        <label>
          idInstance
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            placeholder="3100000000"
            value={idInstance}
            onChange={(e) => setIdInstance(e.target.value)}
          />
        </label>
        <label>
          apiTokenInstance
          <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
        </label>
        <details>
          <summary>Другой адрес API</summary>
          <label>
            apiUrl
            <input
              type="url"
              autoComplete="off"
              placeholder={defaultApiUrl(/^\d{4}/.test(idInstance) ? idInstance : "3100")}
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
            />
          </label>
        </details>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={pending}>
          {pending ? "Проверяем…" : "Войти"}
        </button>
      </form>
    </main>
  );
}
