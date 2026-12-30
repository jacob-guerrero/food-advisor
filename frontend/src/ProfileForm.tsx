import { type FormEvent, useState } from "react";
import { api, explain } from "./api.ts";
import { ALLERGENS, GOALS, type Profile, targets } from "./profile.ts";

const EMPTY: Profile = {
  goal: "musculo",
  allergies: [],
  weight_kg: null,
  height_cm: null,
  age: null,
  sex: null,
  activity: null,
};

const NUMBERS = [
  { key: "weight_kg", label: "Peso (kg)", min: 30, max: 300, step: 0.1 },
  { key: "height_cm", label: "Estatura (cm)", min: 120, max: 230, step: 1 },
  { key: "age", label: "Edad (desde 18)", min: 18, max: 100, step: 1 },
] as const;

type Props = { profile: Profile | null; onSaved: (profile: Profile | null) => void };

export function ProfileForm({ profile, onSaved }: Props) {
  const [form, setForm] = useState(profile ?? EMPTY);
  const [consent, setConsent] = useState(profile !== null);
  const [status, setStatus] = useState("");
  const change = (patch: Partial<Profile>) => setForm((f) => ({ ...f, ...patch }));
  const daily = profile && targets(profile);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const me = await api.saveProfile(form);
      onSaved(me.profile);
      setStatus("Perfil guardado.");
    } catch (error) {
      setStatus(explain(error, { 401: "Tu sesión venció. Entra de nuevo." }));
    }
  }

  async function erase() {
    try {
      await api.deleteProfile();
      setForm(EMPTY);
      setConsent(false);
      onSaved(null);
      setStatus("Datos del perfil borrados.");
    } catch (error) {
      setStatus(explain(error));
    }
  }

  return (
    <section className="card">
      <h2>Mi perfil</h2>
      <form onSubmit={submit} className="stack">
        <label>
          Mi meta
          <select
            value={form.goal}
            onChange={(e) => change({ goal: e.target.value as Profile["goal"] })}
          >
            {Object.entries(GOALS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="checks">
          <legend>Mis alergias</legend>
          {ALLERGENS.map((a) => (
            <label key={a} className="check">
              <input
                type="checkbox"
                checked={form.allergies.includes(a)}
                onChange={(e) =>
                  change({
                    allergies: e.target.checked
                      ? [...form.allergies, a]
                      : form.allergies.filter((x) => x !== a),
                  })
                }
              />
              {a}
            </label>
          ))}
        </fieldset>
        <details>
          <summary>Calcular mis metas diarias (opcional)</summary>
          <div className="stack">
            {NUMBERS.map(({ key, label, ...limits }) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  {...limits}
                  value={form[key] ?? ""}
                  onChange={(e) =>
                    change({ [key]: e.target.value === "" ? null : Number(e.target.value) })
                  }
                />
              </label>
            ))}
            <label>
              Sexo (para el cálculo)
              <select
                value={form.sex ?? ""}
                onChange={(e) => change({ sex: (e.target.value || null) as Profile["sex"] })}
              >
                <option value="">Sin elegir</option>
                <option value="f">Mujer</option>
                <option value="m">Hombre</option>
              </select>
            </label>
            <label>
              Actividad física
              <select
                value={form.activity ?? ""}
                onChange={(e) =>
                  change({ activity: (e.target.value || null) as Profile["activity"] })
                }
              >
                <option value="">Sin elegir</option>
                <option value="baja">Poca</option>
                <option value="media">Ejercicio 1 a 3 días</option>
                <option value="alta">Ejercicio 4 días o más</option>
              </select>
            </label>
          </div>
        </details>
        <label className="check">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          Autorizo guardar estos datos de salud para mis recomendaciones. Son sensibles, darlos es
          opcional, solo yo los veo y puedo borrarlos.
        </label>
        <button type="submit" className="primary">
          Guardar perfil
        </button>
      </form>
      {daily && (
        <p>
          <strong>Al día, aproximadamente:</strong> {daily.kcal} kcal, {daily.proteina} g de
          proteína, máximo {daily.azucar} g de azúcar, {daily.grasaSat} g de grasa saturada y{" "}
          {daily.sodio} mg de sodio. Es una estimación, no una dieta.
        </p>
      )}
      {profile && (
        <button type="button" onClick={erase}>
          Borrar datos del perfil
        </button>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
