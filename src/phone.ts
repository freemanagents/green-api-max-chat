/** Приводит ввод к международному формату из одних цифр: «8 (999) 123-45-67» → «79991234567». */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (input.trim().startsWith("+")) return digits;
  // Белорусская запись «8 029 …»: в России кодов на 0 нет.
  if (/^80\d{9}$/.test(digits)) return `375${digits.slice(2)}`;
  if (digits.length === 11 && digits.startsWith("8")) return `7${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("9")) return `7${digits}`;
  return digits;
}

/** Возвращает текст ошибки или null. MAX принимает только номера России и Беларуси. */
export function validatePhone(phone: string, typeInstance: string): string | null {
  if (typeInstance === "v3") {
    return /^(7\d{10}|375\d{9})$/.test(phone) ? null : "Введите номер России (+7) или Беларуси (+375) полностью";
  }
  return /^[1-9]\d{9,14}$/.test(phone) ? null : "Введите номер полностью, с кодом страны";
}

export function formatPhone(phone: string): string {
  const ru = /^7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  if (ru) return `+7 ${ru[1]} ${ru[2]}-${ru[3]}-${ru[4]}`;
  const by = /^375(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  if (by) return `+375 ${by[1]} ${by[2]}-${by[3]}-${by[4]}`;
  return `+${phone}`;
}
