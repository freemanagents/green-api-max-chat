import { expect, test } from "vitest";
import { formatPhone, normalizePhone, validatePhone } from "./phone";

test.each([
  ["+7 (999) 123-45-67", "79991234567"],
  ["8 999 123 45 67", "79991234567"],
  ["9991234567", "79991234567"],
  ["8 029 123-45-67", "375291234567"],
  ["+375 29 123-45-67", "375291234567"],
  ["+84 912 345 678", "84912345678"],
])("нормализует %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

test("для MAX подходят только номера России и Беларуси", () => {
  expect(validatePhone("79991234567", "v3")).toBeNull();
  expect(validatePhone("375291234567", "v3")).toBeNull();
  expect(validatePhone("7999123456", "v3")).not.toBeNull();
  expect(validatePhone("995591234567", "v3")).not.toBeNull();
  expect(validatePhone("995591234567", "telegram")).toBeNull();
});

test("показывает номер в читаемом виде", () => {
  expect(formatPhone("79991234567")).toBe("+7 999 123-45-67");
  expect(formatPhone("375291234567")).toBe("+375 29 123-45-67");
  expect(formatPhone("995591234567")).toBe("+995591234567");
});
