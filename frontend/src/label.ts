import type { Key } from "./score.ts";

const API = `${import.meta.env.BASE_URL}api`;
const CODE_STORE = "codigo-acceso";

export async function labelReadingEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${API}/health`);
    return res.ok && (await res.json()).labelReading === true;
  } catch {
    return false;
  }
}

async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error())), "image/jpeg", 0.85),
  );
}

export type LabelData = { name: string | null; values: Partial<Record<Key, number | null>> };

export async function readLabel(file: File): Promise<LabelData> {
  const code = localStorage.getItem(CODE_STORE) ?? window.prompt("Código de acceso") ?? "";
  const res = await fetch(`${API}/v1/label`, {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "X-Access-Code": encodeURIComponent(code) },
    body: await shrink(file),
    signal: AbortSignal.timeout(90_000),
  });
  if (res.status === 401) {
    localStorage.removeItem(CODE_STORE);
    throw new Error("Código de acceso incorrecto.");
  }
  if (res.status === 429) throw new Error("Demasiadas fotos seguidas. Espera un rato.");
  if (!res.ok) throw new Error("No pude leer la tabla. Toma la foto de frente y con luz.");
  localStorage.setItem(CODE_STORE, code);
  return res.json();
}
