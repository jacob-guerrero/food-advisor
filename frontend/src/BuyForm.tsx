import { type FormEvent, useState } from "react";
import type { NewPurchase } from "./api.ts";
import { isoDate, parsePrice } from "./weeks.ts";

export function BuyForm({ onBuy }: { onBuy: (data: NewPurchase) => Promise<string> }) {
  const today = isoDate(new Date());
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const price_cop = parsePrice(price);
    if (price_cop === undefined) {
      setStatus("Escribe el precio en pesos, sin centavos.");
      return;
    }
    setBusy(true);
    setStatus(await onBuy({ quantity: Number(quantity), price_cop, bought_on: date }));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="stack">
      <div className="grid">
        <label>
          Cantidad
          <input
            type="number"
            min="1"
            max="100"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
        <label>
          Precio total (opcional)
          <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <label>
        Fecha
        <input
          type="date"
          max={today}
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <button type="submit" className="primary" disabled={busy}>
        🛒 Registrar compra
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
