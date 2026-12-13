# LIVE ARENA AI — versión inicial

## Qué incluye
- Página web responsive con Arena de Robots y Torre de Likes (interfaz inicial).
- Servidor Node.js + Express.
- WebSocket para distribuir eventos.
- Adaptador inicial para `tiktok-live-connector`.
- Endpoint `/health`.

## Requisitos
- Node.js 20 o superior.
- Un entorno donde ejecutar un servidor Node.js (por ejemplo, Replit).

## Ejecutar
```bash
npm install
npm start
```
Abre la URL pública que te proporcione el entorno. El servidor escucha en `PORT` o en el puerto 3000.

## Variables de entorno
- `PORT`: normalmente la asigna la plataforma.
- `ADMIN_TOKEN`: recomendable en despliegues públicos. Define un secreto largo y privado. Después introdúcelo en el campo Token administrador de la web.

## Conectar TikTok
1. Despliega primero la aplicación.
2. Abre la web y escribe el usuario público de TikTok sin `@`.
3. Introduce el `ADMIN_TOKEN` si lo configuraste.
4. Pulsa «Conectar LIVE».

La conexión depende de que la versión instalada de `tiktok-live-connector` sea compatible con TikTok y con el LIVE objetivo. TikTok puede cambiar sus protocolos y limitar conexiones. No introduzcas contraseñas de TikTok ni tokens privados en la web.

## Importante
Esta es una base inicial funcional para el servidor y la interfaz, no una plataforma terminada. Los dos juegos son prototipos visuales: faltan reglas completas de combate, persistencia, panel de control avanzado, pruebas de carga, controles de seguridad adicionales y validación real de los eventos TikTok en un LIVE autorizado.

El servidor no guarda credenciales de TikTok. Protege `ADMIN_TOKEN` y no lo compartas públicamente.
