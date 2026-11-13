# Demo Inventario + POS

> **Demo en vivo:** se publica en Vercel (enlace en la descripción del repositorio).
> Usuarios de prueba: `admin` / `demo123` · `cajero` / `demo123`

![Dashboard de la demo](capturas/dashboard.png)

![Punto de venta](capturas/pos.png)

Demo funcional de inventario y punto de venta para pymes (negocio ficticio: **Ferretería El Tornillo**, Guayaquil, USD). Es HTML + CSS + JavaScript con ES modules, sin build. Los datos viven solo en el `localStorage` del navegador.

## Cómo probarla

1. Sírvela con cualquier servidor estático. Los ES modules no cargan con `file://`.
   - En línea: GitHub Pages o Vercel publican la raíz de este repositorio tal cual (no hay build).
   - En local: `npx serve .` o `python -m http.server 8000` desde la raíz del repo y abre `http://localhost:8000/`.
2. Ingresa con una cuenta de prueba:
   - `admin` / `demo123`: acceso total.
   - `cajero` / `demo123`: POS, cierre de turno y consulta de stock. También existe `cajero2`.
3. Recorrido sugerido:
   - **POS (cajero):** escribe "teflón" y presiona Enter. Sube la cantidad hasta el stock disponible y verás que no deja pasar de ahí. Prueba un descuento de 15 % (se bloquea, el máximo es 10 %) y cobra con pago mixto.
   - **Cierre de turno:** ingresa un efectivo contado distinto al esperado. Pide una observación y registra el faltante o sobrante.
   - **Compras (admin):** compra brochas (stock bajo) y revisa en **Kardex** el nuevo saldo y el costo promedio ponderado.
   - **Historial de ventas (admin):** anula una venta con motivo. El stock vuelve y la venta sale de los reportes.
   - **Reportes:** cambia de pestaña y exporta a CSV.
   - **Configuración → Restablecer demo** vuelve a los datos iniciales.

## Estructura

```
index.html          CSP, banner de demo, Chart.js por CDN con SRI
styles.css          Paleta "Arena cálida", responsive, @media print para el ticket de 80 mm
js/app.js           Router por hash (#/dashboard, #/pos, ...) y sesión con roles
js/store.js         Persistencia en localStorage, versión de esquema, migraciones, reset
js/seed.js          Datos ficticios deterministas (40 productos, 60 días de ventas)
js/domain.js        Reglas de negocio: ventas, IVA, compras, kardex, turnos
js/ui.js            Render seguro (createElement/textContent), validación, modales, CSV
js/charts.js        Envoltura de Chart.js
js/modules/*.js     Un archivo por módulo
capturas/           Dashboard y POS a 1600×1000
ficha/              Ficha del catálogo de servicios (ES/EN) en JSON
```

## Seguridad en la demo

- Nada se inserta con `innerHTML`: todo pasa por `createElement` y `textContent`.
- CSP restrictiva (`script-src 'self' https://cdn.jsdelivr.net`, `style-src 'self'`, `object-src 'none'`).
- Chart.js 4.4.1 con `integrity` (SRI) y `crossorigin`. Si el CDN falla, los gráficos muestran un aviso y los datos siguen en tabla.
- Validación de números (≥ 0, máximo 2 decimales en precios), campos obligatorios, SKU, código de barras y RUC únicos.
- El CSV exportado neutraliza celdas que empiezan con `=`, `+`, `-` o `@` (inyección de fórmulas).
- Sin APIs, sin claves, sin cookies.
- **Los roles son solo de interfaz.** Cualquiera puede editar el `localStorage`. Para eso existe la versión de producción.

## Qué cambia en producción

| Demo | Producción |
|---|---|
| `localStorage` | Next.js + PostgreSQL (Neon) con ORM y consultas parametrizadas, o colecciones de Payload |
| Usuarios en texto plano | Autenticación real (Payload auth o Auth.js), contraseñas con argon2/bcrypt, sesiones `httpOnly` + `Secure` + `SameSite` |
| Roles en la interfaz | Permisos (RBAC) validados **en el servidor** en cada acción |
| Validación en el navegador | Además, validación con zod en el servidor, límite de intentos de login y HTTPS |
| Kardex local | Bitácora de auditoría (quién vendió, anuló o ajustó) y respaldos automáticos de la base |
| Ticket de demostración | Facturación electrónica real a través de un proveedor autorizado por el SRI |
| Datos ficticios | Datos de clientes tratados conforme a la LOPDP de Ecuador |
