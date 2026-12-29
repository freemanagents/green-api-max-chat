import { expect, test } from "vitest";
import { parseNotification } from "./notifications";

const incoming = {
  typeWebhook: "incomingMessageReceived",
  timestamp: 1763115112,
  idMessage: "1763115112345",
  senderData: {
    chatId: "10000000",
    chatName: "Анна Петрова",
    chatType: "user",
    sender: "10000000",
    senderName: "Анна Петрова",
    senderPhoneNumber: 79876543210,
  },
  messageData: { typeMessage: "textMessage", textMessageData: { textMessage: "Привет" } },
};

test("входящий текст", () => {
  expect(parseNotification(incoming)).toEqual({
    type: "message",
    direction: "in",
    chatId: "10000000",
    chatName: "Анна Петрова",
    phone: "79876543210",
    idMessage: "1763115112345",
    text: "Привет",
    time: 1763115112000,
  });
});

test("входящий текст со ссылкой", () => {
  const messageData = { typeMessage: "extendedTextMessage", extendedTextMessageData: { text: "https://example.com" } };
  expect(parseNotification({ ...incoming, messageData })).toMatchObject({ text: "https://example.com" });
});

test("сообщение с телефона — исходящее, без номера собеседника", () => {
  expect(parseNotification({ ...incoming, typeWebhook: "outgoingMessageReceived" })).toMatchObject({
    direction: "out",
    phone: "",
  });
});

test("реакция — не сообщение, хотя её текст лежит в том же поле", () => {
  const messageData = { typeMessage: "reactionMessage", extendedTextMessageData: { text: "👍" } };
  expect(parseNotification({ ...incoming, messageData })).toBeNull();
});

test("файлы, группы, каналы и служебные уведомления пропускаются", () => {
  expect(parseNotification({ ...incoming, messageData: { typeMessage: "imageMessage" } })).toBeNull();
  expect(
    parseNotification({ ...incoming, senderData: { ...incoming.senderData, chatId: "-698", chatType: "group" } }),
  ).toBeNull();
  expect(parseNotification({ ...incoming, senderData: { chatId: "-698" } })).toBeNull();
  expect(parseNotification({ typeWebhook: "stateInstanceChanged", stateInstance: "authorized" })).toBeNull();
  expect(parseNotification(null)).toBeNull();
});

test("статусы доставки и отказа", () => {
  const status = { typeWebhook: "outgoingMessageStatus", chatId: "10000000", idMessage: "1" };
  expect(parseNotification({ ...status, status: "read" })).toEqual({ type: "status", idMessage: "1", status: "read" });
  expect(parseNotification({ ...status, status: "noAccount" })).toMatchObject({ status: "failed" });
  expect(parseNotification({ ...status, status: "что-то новое" })).toBeNull();
});
