import type { Draft } from "./products.ts";
import type { Profile } from "./profile.ts";

const BASE = `${import.meta.env.BASE_URL}api`;

export type Me = {
  username: string;
  invite_code: string;
  members: string[];
  profile: Profile | null;
};
export type Product = Draft & { id: number };
export type Purchase = {
  id: number;
  quantity: number;
  price_cop: number | null;
  bought_on: string;
  buyer: string | null;
  product: Product;
};
export type PantryItem = Purchase & { remaining: number };
export type Consumption = {
  id: number;
  packages: number;
  wasted: boolean;
  eaten_on: string;
  purchase: Purchase;
};
export type NewConsumption = {
  purchase_id: number;
  /** Paquetes; null es todo lo que quedaba. */
  amount: number | null;
  wasted: boolean;
  eaten_on: string;
};

export type NewPurchase = { quantity: number; price_cop: number | null; bought_on: string };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(0, "Sin conexión con el servidor.");
  }
  if (!res.ok) throw new ApiError(res.status, "Algo salió mal. Revisa los datos.");
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Mensaje según el código HTTP, para cada pantalla. */
export const explain = (error: unknown, byStatus: Record<number, string> = {}) =>
  error instanceof ApiError
    ? (byStatus[error.status] ?? error.message)
    : "Algo salió mal. Intenta de nuevo.";

export async function health(): Promise<{ accounts: boolean; labelReading: boolean }> {
  try {
    return await request("/health");
  } catch {
    return { accounts: false, labelReading: false };
  }
}

export const api = {
  me: () => request<Me>("/v1/me"),
  register: (data: { username: string; password: string; consent: boolean; invite_code: string }) =>
    request<Me>("/v1/auth/register", "POST", data),
  login: (data: { username: string; password: string }) =>
    request<Me>("/v1/auth/login", "POST", data),
  logout: () => request<void>("/v1/auth/logout", "POST"),
  deleteAccount: (password: string) => request<void>("/v1/me", "DELETE", { password }),
  products: () => request<Product[]>("/v1/products"),
  saveProduct: ({ code, name, values, allergens, category, grams }: Draft) =>
    request<Product>("/v1/products", "PUT", { code, name, values, allergens, category, grams }),
  saveProfile: (data: Profile) => request<Me>("/v1/me/profile", "PUT", { ...data, consent: true }),
  deleteProfile: () => request<void>("/v1/me/profile", "DELETE"),
  deleteProduct: (id: number) => request<void>(`/v1/products/${id}`, "DELETE"),
  purchases: () => request<Purchase[]>("/v1/purchases"),
  pantry: () => request<PantryItem[]>("/v1/pantry"),
  consumption: () => request<Consumption[]>("/v1/consumption"),
  addConsumption: (data: NewConsumption) => request<Consumption>("/v1/consumption", "POST", data),
  deleteConsumption: (id: number) => request<void>(`/v1/consumption/${id}`, "DELETE"),
  addPurchase: (data: NewPurchase & { product_id: number }) =>
    request<Purchase>("/v1/purchases", "POST", data),
  deletePurchase: (id: number) => request<void>(`/v1/purchases/${id}`, "DELETE"),
};
