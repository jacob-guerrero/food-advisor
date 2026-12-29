# Arquitectura (MVP)

**Objetivo:** en el celular, comparar 2 o 3 productos y decir cuál conviene según la meta. App en español, para Colombia.

**Stack:** React + TypeScript + Vite, servido por nginx en un contenedor.

**Datos y puntaje:** Open Food Facts directo desde el navegador; reglas fijas y sellos estimados en `frontend/src/score.ts`. Mis productos se guardan en el celular (localStorage).

**Backend (FastAPI):** solo lee la foto de la tabla nutricional, porque la llave de la API no puede ir en el navegador. Sin base de datos.

**Modelo de datos:** `Producto { nombre, alergenos[], por 100 g: kcal, proteina, azucar, grasaSat?, fibra?, sodio? (g) }`.

**Límites:** todos los valores son por 100 g/ml; no es consejo médico.

**Entornos:** `npm run dev` (desarrollo), `docker compose up` (build de producción). Variables en `.env.example`. Plan de la app completa: `plan.md`.
