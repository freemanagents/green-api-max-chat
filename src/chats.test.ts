import { expect, test } from "vitest";
import { chatsReducer, emptyState, type ChatsAction, type ChatsState } from "./chats";

const run = (actions: ChatsAction[], state: ChatsState = emptyState) => actions.reduce(chatsReducer, state);

const create: ChatsAction = { type: "create", chatId: "100", phone: "79991234567", time: 1 };
const sending: ChatsAction = { type: "sending", chatId: "100", key: "a", text: "Привет", time: 2 };
const sent: ChatsAction = { type: "sent", chatId: "100", key: "a", idMessage: "id1" };
const status = (value: "delivered" | "read" | "failed"): ChatsAction => ({
  type: "event",
  visible: true,
  event: { type: "status", idMessage: "id1", status: value },
});
const incoming = (chatId = "100", idMessage = "in1", visible = true): ChatsAction => ({
  type: "event",
  visible,
  event: { type: "message", direction: "in", chatId, chatName: "Анна", phone: "7", idMessage, text: "Ответ", time: 3 },
});

test("ответ попадает в чат, созданный по номеру", () => {
  const { chats } = run([create, sending, sent, incoming()]);
  expect(chats).toHaveLength(1);
  expect(chats[0]).toMatchObject({ name: "Анна", phone: "79991234567", unread: 0 });
  expect(chats[0].messages.map((m) => m.text)).toEqual(["Привет", "Ответ"]);
});

test("повторное уведомление не создаёт дубль", () => {
  expect(run([create, incoming(), incoming()]).chats[0].messages).toHaveLength(1);
});

test("сообщение от нового собеседника создаёт чат с непрочитанным", () => {
  const state = run([create, incoming("200")]);
  expect(state.activeId).toBe("100");
  expect(state.chats[1]).toMatchObject({ id: "200", unread: 1 });
  expect(run([{ type: "open", chatId: "200" }], state).chats[1].unread).toBe(0);
});

test("в свёрнутой вкладке сообщение открытого чата остаётся непрочитанным до возвращения", () => {
  const state = run([create, incoming("100", "in1", false)]);
  expect(state.chats[0].unread).toBe(1);
  expect(run([{ type: "seen" }], state).chats[0].unread).toBe(0);
});

test("статус, обогнавший ответ sendMessage, не теряется", () => {
  const state = run([create, sending, status("delivered"), sent]);
  expect(state.chats[0].messages[0].status).toBe("delivered");
  expect(state.earlyStatuses).toEqual({});
});

test("статус не откатывается назад", () => {
  expect(run([create, sending, sent, status("read"), status("delivered")]).chats[0].messages[0].status).toBe("read");
});

test("отказ после отправки виден, повтор сбрасывает ошибку", () => {
  const failed = run([create, sending, sent, status("failed")]);
  expect(failed.chats[0].messages[0].status).toBe("failed");
  const again = run([{ type: "resending", chatId: "100", key: "a" }], failed);
  expect(again.chats[0].messages[0]).toMatchObject({ status: "sending", idMessage: undefined, error: undefined });
});

test("«отправлено», пришедшее после отказа, не прячет ошибку", () => {
  const late: ChatsAction = { type: "event", visible: true, event: { type: "status", idMessage: "id1", status: "sent" } };
  expect(run([create, sending, sent, status("failed"), late]).chats[0].messages[0].status).toBe("failed");
});

test("из нескольких обогнавших статусов остаётся старший", () => {
  const state = run([create, sending, status("read"), status("delivered"), sent]);
  expect(state.chats[0].messages[0].status).toBe("read");
});

test("старое сообщение из очереди не опускает чат в списке", () => {
  const state = run([{ ...create, time: 10 }, incoming()]);
  expect(state.chats[0].updatedAt).toBe(10);
});

test("ответ с телефона снимает непрочитанные", () => {
  const state = run([create, incoming("200")]);
  const reply: ChatsAction = {
    type: "event",
    visible: true,
    event: { type: "message", direction: "out", chatId: "200", chatName: "Анна", phone: "", idMessage: "o1", text: "Да", time: 4 },
  };
  expect(run([reply], state).chats[1].unread).toBe(0);
});
