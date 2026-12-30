# Food Advisor

Compara productos según tu meta (ganar músculo, bajar o subir de peso).

La primera vez, crea `.env` con la contraseña de la base de datos:

```bash
[ -f .env ] || printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 24)" > .env
```

```bash
docker compose up --build
```
Abre http://localhost:8080

Desarrollo: `cd frontend && npm ci && npm run dev`. Pruebas: `npm test`, `npm run lint`, `npm run build`.
Backend: `cd backend && pip install -r requirements-dev.txt && pytest`.

## Cuentas y compras
En **Cuenta** se crea un usuario; con el código de invitación otra persona entra al mismo hogar.
Los datos quedan en el volumen `db-data` (`docker compose down -v` lo **borra**). Respaldo:

```bash
docker compose exec db pg_dump -U food food > respaldo.sql
```

No hay recuperación de contraseña todavía.

## Foto de la tabla nutricional (opcional, se paga)
Copia `.env.example` a `.env`, llena `ANTHROPIC_API_KEY` y `ACCESS_CODE` y vuelve a correr `docker compose up --build`.
La app pide el código una vez. Usa `claude-opus-5-6` (cerca de 2 centavos de dólar por foto, estimado);
el modelo está en `backend/app/label.py`. Máximo 30 fotos por hora.

## Cámara en vivo y HTTPS
El escaneo en vivo solo funciona en HTTPS o `localhost`; en `http://<IP>` se usa una foto.
Para publicar el frontend gratis: en GitHub, Settings → Pages → Source: *GitHub Actions*, y luego
Actions → pages → *Run workflow*. Queda en `https://<usuario>.github.io/food-advisor/`, sin la foto de tabla.
Los productos guardados se quedan en cada dirección por separado.

## En el celular (WSL2 en modo NAT)
El celular no llega directo a WSL. En PowerShell **como administrador** en Windows:

```powershell
netsh interface portproxy add v4tov4 listenport=8080 listenaddress=0.0.0.0 connectport=8080 connectaddress=127.0.0.1
netsh advfirewall firewall add rule name="food-advisor" dir=in action=allow protocol=TCP localport=8080 profile=private
```
Luego abre `http://<IP-de-tu-PC>:8080` desde el mismo Wi-Fi (la IP sale con `ipconfig`).
Para deshacerlo: `netsh interface portproxy delete v4tov4 listenport=8080 listenaddress=0.0.0.0` y `netsh advfirewall firewall delete rule name="food-advisor"`.
