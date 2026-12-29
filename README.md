# Чат MAX на GREEN-API

Веб-чат для отправки и получения текстовых сообщений MAX через [GREEN-API](https://green-api.com/max). Тестовое задание на должность «Фронтенд-разработчик React».

**Открыть: https://freemanagents.github.io/green-api-max-chat/**

![Переписка](docs/img/chat-desktop.png)

<p>
  <img src="docs/img/list-mobile.png" width="240" alt="Список чатов на телефоне">
  <img src="docs/img/chat-mobile.png" width="240" alt="Переписка на телефоне">
</p>

Ещё экраны: [вход](docs/img/login-desktop.png), [новый чат](docs/img/new-chat-desktop.png). Скриншоты сняты на имитации API, имена и номера вымышленные.

## Как проверить

1. В [личном кабинете GREEN-API](https://console.green-api.com) создайте инстанс MAX и авторизуйте его.
2. Откройте чат, введите `idInstance` и `apiTokenInstance`.
3. Если приём сообщений у инстанса выключен (у нового так по умолчанию), чат предложит его включить. Настройка применяется до 5 минут.
4. Нажмите «+», введите номер получателя и отправьте сообщение.
5. Ответ получателя появится в чате сам.

## Локальный запуск

Нужен Node.js 20.19 или новее.

```bash
git clone https://github.com/freemanagents/green-api-max-chat.git
cd green-api-max-chat
npm ci
npm run dev
```

Откройте http://localhost:5173. Переменные окружения не нужны.

## Как устроено

React 19, TypeScript, Vite. Бэкенда нет: браузер обращается к GREEN-API напрямую.

| Метод | Зачем |
|---|---|
| `getStateInstance` | проверка данных при входе |
| `checkAccount` | получить `chatId` по номеру |
| `sendMessage` | отправка |
| `receiveNotification`, `deleteNotification` | получение: ответы и статусы доставки |
| `getSettings`, `setSettings` | проверить и по кнопке включить приём сообщений |

- `src/api.ts` — запросы к GREEN-API и тексты ошибок
- `src/notifications.ts` — разбор уведомлений
- `src/chats.ts` — состояние переписки, чистые функции
- `src/messenger.ts` — опрос очереди, отправка, сохранение
- `src/components/` — интерфейс

Решения, которые не видны сразу:

- **Чат привязан к `chatId`, а не к номеру.** MAX присылает ответы с внутренним идентификатором, поэтому он запрашивается при создании чата.
- **Уведомление удаляется из очереди только после сохранения.** Если удалить не удалось, оно придёт снова, и повтор отсеется по `idMessage`.
- **Очередь читает одна вкладка.** Иначе вкладки забирали бы сообщения друг у друга.
- **Ключ доступа хранится в `sessionStorage`** до закрытия вкладки, история — в `localStorage`. Кнопка «Выйти» удаляет и то и другое.

Группы, каналы и вложения не показываются: по заданию нужны только текстовые сообщения.

## Тесты

```bash
npm test                          # логика
npx playwright install chromium
npm run build && npm run e2e      # сценарии в браузере, компьютер и телефон
```

Сценарии в браузере идут на имитации GREEN-API: [e2e/fake-green-api.ts](e2e/fake-green-api.ts).
