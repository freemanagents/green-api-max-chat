import { expect, test } from "vitest";
import { ApiError } from "./api";

test("истёкшее ожидание не выдаётся за отсутствие интернета", () => {
  const timeout = new ApiError(0, String(new DOMException("The operation timed out", "TimeoutError")));
  expect(timeout.message).toBe("GREEN-API не ответил вовремя");
  expect(timeout.timedOut).toBe(true);

  const offline = new ApiError(0, "TypeError: Failed to fetch");
  expect(offline.message).toContain("Нет связи");
  expect(offline.timedOut).toBe(false);
});
