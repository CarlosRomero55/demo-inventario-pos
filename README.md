# Demo Inventario + POS

> **Demo en vivo:** https://demo-inventario-pos.vercel.app
> Cuentas de prueba: `admin`, `supervisor` y `cajero`, todas con la contraseña `demo123` (o el botón «Entrar como…»).

![Dashboard de la demo](capturas/dashboard.png)

![Punto de venta](capturas/pos.png)

Demo funcional de inventario y punto de venta para pymes (negocio ficticio: **Ferretería El Tornillo**, Guayaquil, USD).

- **Pantalla:** HTML + CSS + JavaScript con ES modules, sin build, publicada en Vercel.
- **Servidor:** FastAPI (Python) en Render con PostgreSQL en Neon. Vercel reenvía `/api/*` al servidor, así que
  el navegador habla con un solo origen.
- **Una tienda por visitante:** al entrar, el servidor crea tu propia ferretería con 2 meses de ventas ficticias,
  aislada de las demás con Row-Level Security de PostgreSQL. Se borra sola a las 24 horas.

El plan de mejoras por fases y el estado de cada una están en [docs/REVISION-Y-PLAN.md](docs/REVISION-Y-PLAN.md).

## Qué hace

| Área | Funciones |
|---|---|
| Caja | Búsqueda y lector de código de barras con la cámara, descuentos con tope por rol, pago mixto, vuelto, ticket de 80 mm, proforma en PDF y por WhatsApp, cliente en la venta, cierre de turno con faltante o sobrante |
| Clientes | Cédula, RUC o pasaporte (cifrados en la base), búsqueda, registro desde la caja |
| Inventario | Productos, categorías, proveedores, compras con costo promedio ponderado, kardex, ajustes con motivo, etiquetas de prueba |
| Análisis | Dashboard, reportes con CSV, pedido sugerido por proveedor, «Pregúntale a tu negocio» |
| Demo | Recorrido guiado, escenarios por enlace (`?escenario=venta`, `cierre-de-caja`, `dashboard`, `pedido`, `escaner`), otra caja que vende sola («En vivo») |

## Roles

| Acción | Cajero | Supervisor | Administrador |
|---|---|---|---|
| Vender, registrar clientes, cerrar su turno | ✓ | ✓ | ✓ |
| Descuento por encima del tope (10 % por defecto) | — | ✓ | ✓ |
| Anular ventas, compras, ajustes, ver costos y reportes | — | ✓ | ✓ |
| Catálogo (productos, categorías, proveedores) y configuración | — | — | ✓ |

Cada permiso se valida **en el servidor**. La pantalla solo oculta los botones.

## Cómo correrla en local

Necesitas Python 3.12 y PostgreSQL 16. El dueño de la base **no** debe ser superusuario (como en Neon), si no,
PostgreSQL se salta las políticas de seguridad por fila.

```bash
cd servidor
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=postgresql://pos:pos_dev@localhost/pos_dev
export CLAVE_DATOS="cualquier-texto-aleatorio-largo"
alembic upgrade head
uvicorn app.main:create_app --factory --port 8110
```

La pantalla necesita que `/api/*` llegue al servidor en el mismo origen (en producción lo hace Vercel). En local,
cualquier proxy sirve; por ejemplo, Vite, Caddy o un `http.server` de Python que reenvíe `/api`.

Pruebas: `pytest -q` dentro de `servidor/` (usa `TEST_DATABASE_URL`, por defecto `pos_test` en localhost).

## Estructura

```
index.html, styles.css   Pantalla (CSP estricta, paleta "Arena cálida", ticket de 80 mm con @media print)
js/api.js                Llamadas a /api con cookie de sesión, CSRF por cabecera y espera del arranque en frío
js/store.js              Copia en memoria de la tienda; cada acción devuelve las filas que cambiaron
js/domain.js             Cálculos de vista previa (IVA, totales) y acciones que valida el servidor
js/modules/*.js          Una pantalla por archivo (pos, clientes, compras, kardex, reportes…)
js/seed.js               Generador original de datos ficticios (el servidor usa una traducción idéntica)
servidor/app/            FastAPI: rutas → servicios → modelos
servidor/migrations/     Alembic: esquema, rol pos_app y políticas de RLS
servidor/tests/          Pruebas contra PostgreSQL real (aislamiento, reglas, permisos, acceso)
render.yaml              Servicio de Render
docs/                    Plan por fases y guía de despliegue
```

## Seguridad

- **Aislamiento por tienda en la base:** cada petición cambia al rol `pos_app` (sin `BYPASSRLS`) y fija
  `app.tienda_id` solo para su transacción. Las políticas `FORCE ROW LEVEL SECURITY` impiden leer o escribir filas
  de otra tienda aunque el código olvide un filtro. Lo comprueban las pruebas.
- **El servidor no confía en el navegador:** precios, IVA, totales, stock, costo promedio, números de venta y
  permisos se calculan en el servidor. Si alguien edita la petición para darse 90 % de descuento, recibe un 403.
- Contraseñas con argon2, sesión en cookie `httpOnly` + `Secure` + `SameSite=Lax`, solo la huella del token en
  la base, límite de intentos de acceso.
- CSRF: toda petición que cambia datos exige una cabecera que un sitio ajeno no puede enviar.
- Identificaciones de clientes cifradas con AES-256-GCM; se buscan por HMAC, sin descifrar.
- Entradas con límites (pydantic, campos extra rechazados), consultas parametrizadas (SQLAlchemy).
- Pantalla sin `innerHTML`, CSP restrictiva, Chart.js con SRI, CSV protegido contra inyección de fórmulas.
- Ningún secreto en el repositorio: la cadena de Neon y la llave de cifrado viven solo en el panel de Render.

## Qué falta para un negocio real

| Demo | Producción |
|---|---|
| Datos ficticios, tienda que se borra a las 24 h | Datos reales con respaldos automáticos y trato conforme a la LOPDP de Ecuador |
| Ticket de demostración | Facturación electrónica a través de un proveedor autorizado por el SRI (fase 2: simulación) |
| Aprobaciones en pantalla | Aprobación del supervisor con su huella y bitácora encadenada (fase 3) |
| Requiere internet | Ventas sin conexión que se sincronizan al volver (fase 5) |
