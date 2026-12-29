import { useState } from "react";
import type { Credentials } from "./api";
import { LoginScreen } from "./components/LoginScreen";
import { MessengerScreen } from "./components/MessengerScreen";
import { Messenger } from "./messenger";
import { loadCredentials, saveCredentials } from "./storage";

export function App() {
  const [messenger, setMessenger] = useState<Messenger | null>(() => {
    const saved = loadCredentials();
    return saved && new Messenger(saved);
  });

  function login(credentials: Credentials) {
    saveCredentials(credentials);
    setMessenger(new Messenger(credentials));
  }

  function logout(keepHistory: boolean) {
    messenger?.logout({ keepHistory });
    setMessenger(null);
  }

  return messenger ? <MessengerScreen messenger={messenger} onLogout={logout} /> : <LoginScreen onLogin={login} />;
}
