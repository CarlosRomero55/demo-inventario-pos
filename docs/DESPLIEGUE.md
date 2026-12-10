# Despliegue del servidor (fase 1)

La pantalla sigue en Vercel. El servidor (carpeta `servidor/`) va a Render y la base a Neon.
Vercel reenvía `/api/*` a `https://demo-inventario-pos.onrender.com` (ver `vercel.json`).

> **Regla:** la cadena de conexión y las llaves se pegan **solo** en los paneles de Neon y Render.
> Nunca en el chat, nunca en el repositorio.

## Orden para no romper la demo publicada

La pantalla nueva necesita el servidor. Por eso todo se prueba primero en la rama `fase-1`:

1. La rama `fase-1` se sube a GitHub. `main` no cambia y la demo publicada sigue funcionando como hoy.
2. Carlos crea la base y el servicio (pasos de abajo) apuntando a la rama `fase-1`.
3. Vercel publica una vista previa de la rama. Se prueba de punta a punta.
4. Con la aprobación de Carlos se fusiona `fase-1` en `main` y en Render se cambia la rama a `main`.

## 1. Base de datos en Neon

1. En el proyecto de Neon que ya usa la escuela, rama principal: **Databases → New database** llamada `pos`
   (una base aparte; no una rama, que copiaría los datos de la escuela). Región: AWS us-east-1.
2. **Connect → Connection string**, con el rol dueño de la base. Sirve la cadena normal o la «pooled»
   (`-pooler`): el servidor fija la tienda con `SET LOCAL`, que funciona en ambas.
3. Copia la cadena para el paso siguiente (no la pegues en ningún otro lugar).

## 2. Servicio en Render

1. **New → Web Service →** repositorio `demo-inventario-pos`.
2. Nombre: **`demo-inventario-pos`** (dirección `https://demo-inventario-pos.onrender.com`, a la que apunta
   `vercel.json`). Si cambia, hay que actualizar la reescritura en `vercel.json`.
3. Rama: `fase-1` (luego `main`). **Root Directory:** `servidor`. Región: Virginia. Plan: Free.
4. Build command: `pip install -r requirements.txt`
5. Start command:
   `alembic upgrade head && uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`
6. Health check path: `/api/salud`
7. Variables de entorno:

| Variable | Valor |
|---|---|
| `PYTHON_VERSION` | `3.12.8` |
| `APP_ENV` | `production` |
| `DEMO_MODE` | `true` |
| `DATABASE_URL` | la cadena de Neon del paso 1 |
| `CLAVE_DATOS` | botón **Generate** de Render (valor aleatorio). No cambiarla después |

Al arrancar, el servidor aplica las migraciones: crea las tablas, el rol `pos_app` y las políticas de RLS.

## 3. Comprobar

- `https://demo-inventario-pos.onrender.com/api/salud` → `{"ok":true}`
- `https://demo-inventario-pos.onrender.com/api/salud/db` → `{"ok":true,"tiendasBorradas":0}`
- La vista previa de Vercel de la rama `fase-1`: entrar como cajero, vender, cerrar turno; entrar como
  supervisor y anular.

## Después de publicar

- Agregar el flujo «Mantener despierta» (igual que en la escuela) para que quien llega desde LinkedIn no espere
  el arranque en frío. Las horas gratuitas de Render se comparten con la escuela (ver riesgos en el plan).
- Vigilar el espacio de Neon: cada tienda ocupa poco y se borra a las 24 horas; `MAX_TIENDAS` (400 por defecto)
  limita cuántas pueden existir a la vez.
