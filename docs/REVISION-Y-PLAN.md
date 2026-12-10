# Revisión y plan de mejoras · Demo Inventario + POS

Documento vivo. Se actualiza **antes** de construir cada fase y al cerrarla.

## Forma de trabajo

Cada mejora sigue este orden, sin saltarse pasos:

1. **Revisar** lo que hay: qué funciona, qué falla y qué falta.
2. **Documentar** aquí el alcance, los criterios de aceptación y las decisiones.
3. **Construir** por fases pequeñas, con pruebas automáticas.
4. **Probar** en un navegador real (computadora y celular), con las mismas cabeceras que producción.
5. **Mostrar** capturas a Carlos y esperar su aprobación.
6. **Publicar**.
7. Recién entonces, **guion → video → texto de LinkedIn**.

---

## 1. Estado actual (revisado el 8/12/2026)

**Arquitectura:** HTML + CSS + JavaScript con ES modules, sin build, publicada en Vercel. Los datos viven
solo en el `localStorage` del navegador de cada visitante; no hay servidor.

**Lo que ya hace:**

| Área | Funciones |
|---|---|
| Caja | POS con búsqueda y lector de código de barras con la cámara, descuentos por línea y global (con tope para cajero), pago mixto, vuelto, ticket de 80 mm, proforma en PDF y por WhatsApp, cierre de turno con faltante o sobrante |
| Inventario | Productos, categorías, proveedores, compras con costo promedio ponderado, kardex, ajustes con motivo, etiquetas de prueba con código de barras |
| Análisis | Dashboard, reportes con exportación a CSV, pedido sugerido por proveedor, «Pregúntale a tu negocio» |
| Demo | Recorrido guiado, escenarios por enlace (`?escenario=…`), datos ficticios deterministas de 60 días |

## 2. Hallazgos: qué mejorar

| # | Hallazgo | Impacto | Estado |
|---|---|---|---|
| H1 | `vercel.json` bloqueaba la cámara (`camera=()`) y el WebAssembly en la CSP: **el escáner no funcionaba en el sitio publicado** | Alto | ✅ Corregido el 8/12 (reproducido y verificado con las cabeceras de producción) |
| H2 | Los roles y los topes de descuento solo existen en la interfaz: cualquiera puede editar el `localStorage` | Alto para un sistema real | ✅ Fase 1: se validan en el servidor |
| H3 | Contraseñas de demo guardadas en texto plano en el navegador | Alto para un sistema real | ✅ Fase 1: argon2 en el servidor |
| H4 | No hay clientes: la factura necesita RUC, cédula o «consumidor final», y el fiado necesita cuentas por cliente | Bloquea las fases 2 y 5 | ✅ Fase 1: módulo Clientes y cliente en la venta |
| H5 | No hay facturación: solo ticket y proforma | Medio | Fase 2 |
| H6 | Anulaciones, descuentos y apertura del cajón no piden aprobación de un supervisor ni quedan en una bitácora inalterable | Alto (robo hormiga) | Fase 3 |
| H7 | Solo hay dos roles (admin y cajero); falta **supervisor** | Medio | ✅ Fase 1 (rol); fase 3 (aprobación con huella) |
| H8 | No hay crédito (fiado) | Medio | Fase 5 |
| H9 | No hay pruebas automáticas ni CI en este repositorio | Medio | ✅ Fase 1: 28 pruebas en PostgreSQL + CI |
| H10 | El README no menciona escáner, proforma, pedido sugerido ni «Pregúntale» | Bajo | ✅ README reescrito |

## 3. Arquitectura objetivo

```
Navegador ── https://demo-inventario-pos.vercel.app ──┬── /            → pantalla (Vercel, estática, rápida)
                                                       └── /api/*       → reescritura de Vercel → servidor
Servidor  ── FastAPI (Python) en Render ── PostgreSQL en Neon
```

- **Un solo origen para el navegador.** Vercel reenvía `/api/*` al servidor, así que las cookies de sesión son
  propias del sitio (`httpOnly`, `Secure`, `SameSite=Lax`) y la llave de acceso del celular (WebAuthn) queda
  ligada a `demo-inventario-pos.vercel.app`.
- **Monolito modular por capas**, igual que el sistema escolar: rutas (HTTP) → servicios (reglas de negocio)
  → modelos (datos). Módulos: acceso, catálogo, ventas, compras e inventario, caja, clientes, facturación, auditoría.
- **El servidor es la fuente de la verdad.** Recalcula totales, IVA, stock y permisos; nunca confía en lo que
  manda el navegador. La pantalla guarda una copia en memoria para seguir siendo rápida.
- **Una tienda por visitante.** Al entrar se crea su «Ferretería El Tornillo» con datos ficticios, aislada de
  las demás y borrada a las 24 horas.
- **Aislamiento en la base de datos (Row-Level Security de PostgreSQL).** Cada tabla lleva `tienda_id` y una
  política `tienda_id = current_setting('app.tienda_id')`. Cada petición fija su tienda al empezar la
  transacción. Con `FORCE ROW LEVEL SECURITY`, ni un error del código deja leer filas de otra tienda.

### Patrones de seguridad

| Patrón | Cómo se aplica |
|---|---|
| Autenticación | Contraseñas con argon2; sesión en el servidor con cookie `httpOnly`; límite de intentos |
| Autorización | Roles validados **en el servidor** en cada acción: admin, supervisor, cajero |
| Firma de la transacción | El supervisor aprueba con su huella (WebAuthn) *esa* operación: el desafío lleva la huella SHA-256 de la operación (venta, monto, descuento). Si algo cambia, la aprobación no vale |
| Auditoría | Bitácora encadenada con huellas: cambiar o borrar un registro rompe la cadena y se detecta |
| Datos | Consultas parametrizadas (SQLAlchemy); datos de clientes ficticios; cédulas de clientes cifradas |
| Web | CSP, cabeceras de seguridad, CSRF por cabecera para la API, sin `innerHTML` |

## 4. Fases

Cada fase se cierra solo con: pruebas automáticas en verde, revisión visual en computadora y celular con las
cabeceras de producción, capturas mostradas a Carlos y su aprobación.

### Fase 1 · Base en el servidor
- Tiendas por visitante (creación, datos ficticios y borrado a las 24 h) con RLS.
- Usuarios y roles (admin, supervisor, cajero), sesión segura, entrada con un toque en la demo.
- Catálogo, clientes, ventas, compras, kardex con costo promedio, ajustes y turnos de caja.
- La pantalla actual pasa a usar la API (sin cambiar su aspecto).
- **Acepta si:** una tienda no puede ver datos de otra (prueba con dos tiendas en PostgreSQL), los totales los
  calcula el servidor, un cajero no puede saltarse el tope de descuento aunque edite la petición, y todas las
  funciones actuales siguen funcionando.

**Estado (9/12/2026): publicada.** Servidor en Render (`demo-inventario-pos.onrender.com`), base `pos` en Neon, probada de punta a punta en la vista previa de Vercel y aprobada por Carlos. Detalle de lo hecho:

| Pieza | Cómo quedó |
|---|---|
| Servidor | `servidor/`: FastAPI + SQLAlchemy 2 + Alembic, por capas (rutas → servicios → modelos) |
| Aislamiento | Rol `pos_app` sin `BYPASSRLS`; cada petición hace `SET LOCAL ROLE pos_app` y fija `app.tienda_id`. RLS forzado en las 11 tablas del negocio; `tiendas` con RLS no forzado (el dueño crea y borra); `sesiones` sin acceso para `pos_app` |
| Tiendas | Se crean al primer «Entrar» con la misma semilla que la pantalla (traducción fiel de `js/seed.js`, verificada contra Node: mismas 1 160 ventas y $16 428,87 para la misma fecha). Vencen a las 24 h y se borran en cascada. Tope de 400 tiendas vivas |
| Acceso | argon2, cookie `httpOnly` de sesión (12 h) y de tienda (24 h), `Path=/api`, límite de 8 intentos fallidos en 10 min, mismo tiempo de respuesta exista o no el usuario |
| Reglas | Precios, IVA, totales, stock, costo promedio, números correlativos y permisos en el servidor. Los totales usan exactamente el mismo redondeo que la pantalla, así el total que ve el cajero es el que se registra |
| Clientes | Cédula, RUC o pasaporte cifrados con AES-256-GCM; búsqueda y duplicados por HMAC; clientes de demo con identificaciones que empiezan con 99 (provincia inexistente) |
| Pantalla | `js/api.js` + `js/store.js` (copia en memoria) + `js/domain.js` (acciones async). Mismo aspecto; se agregan el rol supervisor, el módulo Clientes, el cliente en la caja y en el ticket, y la pantalla «Despertando el servidor» |
| Pruebas | 28 en PostgreSQL con un dueño sin superusuario (como Neon) + 15 comprobaciones en navegador real con las cabeceras de producción y la reescritura `/api` |

**Decisiones tomadas en la fase 1:**

- El supervisor ya existe como rol (descuentos sin tope, anulaciones, compras, ajustes, reportes). Su aprobación
  con huella para la venta de un cajero llega en la fase 3.
- El cajero no recibe costos, compras, kardex ni ventas de otras cajas: se filtran en el servidor, no en la pantalla.
- Al entrar se descarga la tienda completa (~1 MB sin comprimir, ~120 KB con gzip) para que la pantalla siga siendo
  instantánea. Si crece, se pagina en una fase posterior.
- Se despliega primero desde la rama `fase-1` para no romper la demo publicada (ver `docs/DESPLIEGUE.md`).

### Fase 2 · Factura tipo SRI (simulada)
- Clave de acceso de 49 dígitos con dígito verificador módulo 11, XML con la estructura de la factura
  electrónica y RIDE en PDF.
- Marcada en todas partes como **«sin validez tributaria — demostración»**. Sin firma electrónica real, que
  requiere el certificado de un contribuyente.
- **Acepta si:** el dígito verificador coincide con el algoritmo publicado por el SRI en casos de prueba, y el
  XML es válido contra la estructura esperada.

### Fase 3 · Antirrobo en caja
- Rol supervisor. Descuentos sobre el tope, anulaciones y apertura del cajón sin venta piden su aprobación con
  huella, atada a esa operación.
- Bitácora encadenada de todo movimiento de caja.
- **Acepta si:** una aprobación no sirve para otra operación ni para la misma con otro monto, y alterar la
  bitácora se detecta.

### Fase 4 · Detector de robo hormiga
- Tablero que marca, con datos: cajero con anulaciones fuera de lo normal, ventas bajo costo, descuentos
  repetidos al mismo cliente y faltantes de caja seguidos.
- Los datos ficticios incluyen un caso sospechoso para que el tablero tenga algo que mostrar.
- **Acepta si:** cada alerta muestra el dato que la dispara y el umbral usado (nada de «caja negra»).

### Fase 5 · Fiado y ventas sin internet
- Clientes con crédito, límite, abonos, estado de cuenta y recordatorio por WhatsApp; bloqueo al pasar el límite.
- Ventas sin conexión: cola local con identificador único, sincronización al volver la red, sin duplicados
  (mismo patrón que la portería del sistema escolar).
- **Acepta si:** una venta hecha sin red llega una sola vez aunque se reintente, y el fiado respeta el límite
  en el servidor.

## 5. Lo que necesita hacer Carlos (cuando llegue la fase 1)

1. Crear la base en Neon (una base nueva o una rama del proyecto existente).
2. Crear el servicio en Render desde este repositorio (carpeta del servidor).
3. Pegar en el panel de Render la cadena de conexión y las claves. **Nunca en el chat ni en el repositorio.**

## 6. Riesgos y decisiones abiertas

- **Horas del plan gratuito de Render:** 750 h al mes compartidas entre los servicios gratuitos. Con la escuela y
  el POS despiertos en horario de oficina (unas 12 h × 26 días × 2 ≈ 624 h) alcanza, pero no sobra.
- **Arranque en frío de Render:** la pantalla carga al instante desde Vercel; si el servidor está dormido,
  muestra «despertando» mientras tanto (igual que el portafolio).
- **Espacio en Neon (plan gratuito):** cada tienda pesa poco y se borra a las 24 h; se vigila el tamaño.

## 7. Registro

| Fecha | Cambio |
|---|---|
| 8/12/2026 | Revisión inicial y plan. H1 corregido y publicado. |
| 9/12/2026 | Fase 1 construida y probada en local (servidor, RLS, roles, clientes, pantalla conectada). |
| 9/12/2026 | Neon + Render configurados por Carlos; prueba de punta a punta en la vista previa (venta V-001168, anulación como supervisor). Fase 1 publicada en `main` con el flujo «Mantener despierto». |
