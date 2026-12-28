# Food Advisor

Compara productos según tu meta (ganar músculo, bajar o subir de peso).

```bash
docker compose up --build
```
Abre http://localhost:8080

Desarrollo: `cd frontend && npm ci && npm run dev`. Pruebas: `npm test`, `npm run lint`, `npm run build`.

## En el celular (WSL2 en modo NAT)
El celular no llega directo a WSL. En PowerShell **como administrador** en Windows:

```powershell
netsh interface portproxy add v4tov4 listenport=8080 listenaddress=0.0.0.0 connectport=8080 connectaddress=127.0.0.1
netsh advfirewall firewall add rule name="food-advisor" dir=in action=allow protocol=TCP localport=8080 profile=private
```
Luego abre `http://<IP-de-tu-PC>:8080` desde el mismo Wi-Fi (la IP sale con `ipconfig`).
Para deshacerlo: `netsh interface portproxy delete v4tov4 listenport=8080 listenaddress=0.0.0.0` y `netsh advfirewall firewall delete rule name="food-advisor"`.
