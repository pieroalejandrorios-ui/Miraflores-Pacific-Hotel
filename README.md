# Miraflores Pacific Hotel

Web del hotel con cuentas de usuario, reservas de habitaciones, libro de reclamaciones y panel administrativo. Conserva la estructura por módulos y las páginas públicas de la versión actual del repositorio.

## Iniciar en tu equipo

Requiere **Node.js 24 o posterior**. La conexión PostgreSQL utiliza `pg`, fijado en `package.json` y `package-lock.json`.

Desde la carpeta del proyecto:

```sh
npm ci
npm run build
npm start
```

El puerto predeterminado es **http://127.0.0.1:4180**; la configuración local de Supabase utiliza **http://127.0.0.1:4182**. El servidor carga `.env` automáticamente y conecta con Supabase cuando existe `DATABASE_URL`. SQLite queda disponible exclusivamente para desarrollo y pruebas sin esa variable. Abrir el HTML directamente o usar Live Server/GitHub Pages permite mostrar archivos, pero no ejecutar las cuentas ni sus permisos.

## Proyecto Supabase vinculado

- Proyecto: **MirafloresPacificHotel**, región `us-east-2`.
- Referencia: `nqifxjukfktwlknmscdr`.
- [Abrir proyecto](https://supabase.com/dashboard/project/nqifxjukfktwlknmscdr).
- Esquema: `hotel_private`; contiene `users`, `sessions`, `reservations`, `complaints`, `audit` y `rate_limits`.
- La conexión usa el rol PostgreSQL `miraflores_app`, sin privilegios de superusuario, creación de tablas ni acceso al esquema Auth. No se usa la cuenta `postgres` en la aplicación.
- Las tablas tienen RLS y no están expuestas a `anon` ni `authenticated`. La web mantiene su autenticación de servidor; Supabase Auth no reemplaza ese sistema en esta integración.
- El límite de habitaciones se valida en el servidor y en un trigger de PostgreSQL, con bloqueo transaccional por usuario.
- La conexión verifica TLS y el nombre del servidor con el certificado público oficial incluido en `server/certs/supabase-ca.crt`. Nunca se desactiva la validación del certificado.
- `supabase/project.json` identifica el proyecto; `supabase/migrations/` conserva las migraciones aplicadas. No se generan claves de API privilegiadas para el navegador.

Las credenciales de conexión y la clave de cifrado se guardan únicamente en el `.env` local, excluido de Git. Configura esas variables en el alojamiento al desplegar. No copies datos ficticios de la demostración a la base real.

```sh
node server/check-database.cjs
```

Para ejecutar la prueba real sin conservar los registros de prueba, establece `HOTEL_TEST_SUPABASE=1` y ejecuta `node --test tests/supabase.test.cjs`. La prueba usa una transacción que se revierte. Las pruebas normales no escriben en Supabase.

## Roles

| Rol | Acciones |
| --- | --- |
| Visitante | Navegar, consultar habitaciones, crear cuenta e iniciar sesión. |
| Usuario | Navegar, solicitar reservas, consultar/cancelar sus reservas y registrar/consultar sus reclamos. |
| Admin | Consultar las reservas de todos los usuarios, filtrarlas, confirmar/cancelar/finalizar reservas y responder reclamos. |

El registro solicita **nombre de usuario, DNI de 8 dígitos, correo y contraseña de 10 a 128 caracteres**. El nombre, el correo y el DNI no pueden repetirse. El registro público siempre asigna `usuario`, aunque alguien envíe otro rol en la solicitud. La validación del formato del DNI no equivale a una verificación de identidad.

### Crear un administrador

En una terminal local, ejecuta:

```sh
npm run create-admin
```

El asistente solicita usuario, DNI, correo y contraseña; la contraseña se introduce sin mostrarla. No hay cuentas administrativas ni contraseñas predeterminadas en producción. Usa el mismo directorio de datos y la misma clave que el servidor. Al iniciar sesión se vuelve al inicio; las cuentas administradoras acceden a `/pages/admin.html` desde Mi cuenta.

El login y el registro se muestran en una tarjeta flotante compartida, incluida por `scripts/build.cjs` desde `src/modules/compartidos/acceso-modal.html`. Las antiguas direcciones de acceso redirigen al inicio con la tarjeta abierta. Sin sesión, los enlaces a Solicitar reserva abren el login; con sesión, llevan al formulario de reserva. La cabecera muestra el nombre de usuario junto al icono de cuenta.

## Reservas y reclamos

- Cada usuario puede tener **hasta 2 habitaciones activas en total**, sumando todas sus reservas pendientes y confirmadas cuya fecha de salida sea posterior al día actual en Lima. Puede combinar tipos de habitación.
- El límite se comprueba en una transacción de base de datos; incluye solicitudes simultáneas. Cancelar una reserva libera su cantidad.
- Las solicitudes nacen como **pendientes**. El hotel confirma manualmente su disponibilidad. No se implementa un inventario de habitaciones físicas ni se garantiza disponibilidad automática.
- La llegada no puede ser pasada y la salida debe ser posterior. Las reservas guardan código, propietario, fechas, habitaciones, cantidad y estado.
- Los reclamos quedan asociados a su autor y reciben un código. Solo su autor y el administrador pueden consultarlos. El administrador puede marcarlos en revisión o atendidos, dejando una respuesta obligatoria al atenderlos.
- El correo no se verifica por email y no se envían notificaciones automáticas. La recuperación de contraseña se deriva al contacto del hotel; no se simulan restablecimientos ni envíos.

## Organización

- `src/templates/`: composición de las páginas mediante comentarios de inclusión.
- `src/modules/`: fragmentos HTML; incluye acceso, registro, cuenta, reservas, reclamaciones, panel y páginas públicas.
- `src/css/cuentas.css` y `src/css/admin.css`: estilos de las funciones nuevas.
- `src/manifest.json` y `scripts/build.cjs`: páginas y orden de armado.
- `assets/js/`: módulos del navegador para navegación, autenticación, reservas, reclamos y administración.
- `server/`: HTTP, permisos, sesiones, validación y conexión PostgreSQL/Supabase; SQLite solo para pruebas locales.
- `tests/`: pruebas de integración con datos sintéticos y una base temporal, y validación del armado.
- `.data/`: claves locales y archivos privados de desarrollo; excluido de Git y del servidor de archivos públicos.

Edita los módulos y ejecuta `npm run build`. Las páginas finales y `assets/css/style.css` se generan automáticamente. Las plantillas `public-*` conservan las páginas públicas actuales; `assets/css/public-integration.css` externaliza sus atributos de estilo y adapta la navegación a las cuentas.

```sh
node scripts/build.cjs --check
npm test
```

## Seguridad y alojamiento

La versión preparada para Vercel y sus variables se describen en [VERCEL.md](VERCEL.md). Compila con `npm run build:vercel`; todas las rutas privadas pasan por la función Node.js.

Los permisos se comprueban en el servidor tanto para las páginas privadas como para las API. Las contraseñas usan scrypt con sal individual; las sesiones utilizan tokens aleatorios en cookies HttpOnly/SameSite y protección CSRF. El registro no guarda el DNI completo: utiliza un HMAC con clave y los últimos cuatro dígitos. El contenido de los reclamos se cifra con AES-256-GCM; los documentos se devuelven enmascarados. Se limitan los intentos de acceso y los archivos internos no se sirven como contenido público.

Para publicar las funciones necesitas un alojamiento que ejecute Node.js y HTTPS. Los datos y las sesiones persisten en Supabase. GitHub conserva el código; GitHub Pages por sí solo no ejecuta este servidor.

Usa `.env.example` como referencia y configura:

- `NODE_ENV=production`.
- `DATABASE_URL`: conexión privada de PostgreSQL del rol `miraflores_app`. No la incluyas en el HTML ni en JavaScript del navegador. No añadas parámetros `sslmode` que sustituyan la configuración TLS verificada del controlador.
- `APP_ORIGIN`: origen HTTPS real, sin ruta ni barra final. El proxy debe conservar el encabezado Host.
- `HOTEL_DATA_KEY`: clave secreta hexadecimal de 64 caracteres, generada con `crypto.randomBytes(32)`. No la publiques ni la cambies sin migrar los datos existentes.
- `HOTEL_DATA_DIR`: directorio privado y persistente para la base.
- `HOST` y `PORT`: interfaz y puerto del proceso, según el alojamiento.

El servidor y el asistente de administradores cargan `.env` automáticamente; el archivo está excluido de Git. La clave `HOTEL_DATA_KEY` debe ser la misma en todas las instancias de la aplicación. Conserva esa clave: los reclamos cifrados y la identificación del DNI dependen de ella. El pool limita la aplicación a cinco conexiones. Para alojamiento con conectividad únicamente IPv4, usa la dirección de Session Pooler mostrada por el panel Connect de Supabase, conservando el rol limitado y la validación TLS.

Documentación de referencia: [SQLite en Node.js 24](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) y [criptografía en Node.js 24](https://nodejs.org/docs/latest-v24.x/api/crypto.html).
