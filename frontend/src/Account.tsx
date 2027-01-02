import { type FormEvent, useState } from "react";
import { api, explain, type Me } from "./api.ts";
import { ProfileForm } from "./ProfileForm.tsx";

type Props = {
  me: Me | null;
  /** Entrar o salir. */
  onChange: (me: Me | null) => void;
  onProfile: (me: Me) => void;
};

export function Account({ me, onChange, onProfile }: Props) {
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState("");

  async function run(action: () => Promise<void>, byStatus: Record<number, string> = {}) {
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(explain(error, byStatus));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      async () => {
        const user = creating
          ? await api.register({ username, password, consent, invite_code: invite.trim() })
          : await api.login({ username, password });
        setPassword("");
        onChange(user);
      },
      {
        401: "Usuario o contraseña incorrectos.",
        404: "Ese código de invitación no existe.",
        409: "Ese usuario ya existe.",
        422: "Usuario: 3 a 30 letras o números. Contraseña: mínimo 8.",
        429: "Demasiados intentos. Espera 15 minutos.",
      },
    );
  }

  if (me) {
    return (
      <>
        <ProfileForm
          key={me.username}
          profile={me.profile}
          onSaved={(p) => onProfile({ ...me, profile: p })}
        />
        <section className="card">
          <h2>Hola, {me.username}</h2>
          <p>En tu hogar: {me.members.join(", ")}</p>
          <p>
            Para que alguien se una, comparte este código: <strong>{me.invite_code}</strong>
          </p>
          <button
            type="button"
            onClick={() =>
              run(async () => {
                await api.logout();
                onChange(null);
              })
            }
          >
            Cerrar sesión
          </button>
          <details>
            <summary>Borrar mi cuenta</summary>
            <p className="hint">
              Se borran tu usuario y contraseña. Si eres la única persona del hogar, también los
              productos y las compras. No se puede deshacer.
            </p>
            <label>
              Contraseña
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!password}
              onClick={() =>
                run(
                  async () => {
                    await api.deleteAccount(password);
                    setPassword("");
                    onChange(null);
                  },
                  { 403: "Contraseña incorrecta." },
                )
              }
            >
              Borrar definitivamente
            </button>
          </details>
          <p role="status">{status}</p>
        </section>
      </>
    );
  }

  return (
    <section className="card">
      <h2>{creating ? "Crear cuenta" : "Entrar"}</h2>
      <form onSubmit={submit} className="stack">
        <label>
          Usuario
          <input
            autoComplete="username"
            autoCapitalize="none"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete={creating ? "new-password" : "current-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {creating && (
          <>
            <label>
              Código de invitación (si te lo dieron)
              <input value={invite} onChange={(e) => setInvite(e.target.value)} />
            </label>
            <label className="check">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              Autorizo guardar mi usuario, mis productos, mis compras y lo que como para mostrar el
              historial. Mi hogar ve las compras y lo que se bota; lo que como, solo yo. Puedo
              borrar mi cuenta cuando quiera.
            </label>
          </>
        )}
        <button type="submit" className="primary">
          {creating ? "Crear cuenta" : "Entrar"}
        </button>
      </form>
      <button type="button" className="add" onClick={() => setCreating(!creating)}>
        {creating ? "Ya tengo cuenta" : "Crear una cuenta"}
      </button>
      <p role="status">{status}</p>
    </section>
  );
}
