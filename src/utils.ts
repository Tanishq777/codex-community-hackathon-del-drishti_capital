export function inr(amount: number): string {
  return `INR ${new Intl.NumberFormat("en-IN").format(Number(amount) || 0)}`;
}

export function percent(value: number): string {
  return `${Math.round((Number(value) || 0) * 100)}%`;
}

export function progress(raised: number, target: number): number {
  if (!target) return 0;
  return Math.max(0, Math.min(Math.round((raised / target) * 100), 100));
}

export function cleanText(value: FormDataEntryValue | string | null | undefined, fallback: string, maxLength = 120): string {
  const text = String(value || fallback || "")
    .trim()
    .replace(/\s+/g, " ");
  return text.slice(0, maxLength);
}

export function parseAmount(value: string): number {
  return Number(String(value || "").replace(/[^\d]/g, ""));
}

export function labelStatus(value: string): string {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString().slice(-6)}`;
}

export function nowInIndia(): string {
  return new Date().toLocaleString("en-IN");
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || "");
      resolve(value.replace(/^data:[^;]+;base64,/, ""));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}
