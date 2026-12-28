# Arquitectura (MVP)

**Objetivo:** en el celular, comparar 2 o 3 productos y decir cuál conviene según la meta. App en español, para Colombia.

**Stack:** React + TypeScript + Vite, servido por nginx en un contenedor.

**Sin backend ni base de datos:** los datos vienen de Open Food Facts directo desde el navegador y el puntaje son reglas fijas (`frontend/src/score.ts`).
Se agrega FastAPI (+ Postgres) cuando haga falta historial de compras, cuentas, guardar productos colombianos que faltan, o leer etiquetas con IA (la llave no puede ir en el navegador).

**Modelo de datos:** `Producto { nombre, alergenos[], por 100 g: kcal, proteina, azucar, grasaSat?, fibra?, sodio? (g) }`.

**Límites:** nada se guarda; todos los valores son por 100 g/ml; no es consejo médico.

**Entornos:** `npm run dev` (desarrollo), `docker compose up` (build de producción). Sin variables de entorno todavía.
