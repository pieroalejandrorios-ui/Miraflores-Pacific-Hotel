# Miraflores Pacific Hotel

Web del hotel con cuentas de usuario, reservas de habitaciones, libro de reclamaciones y panel administrativo. Conserva la estructura por módulos y las páginas públicas de la versión actual del repositorio.

## Iniciar en tu equipo

Requiere **Node.js 24 o posterior**. No necesita instalar paquetes externos.

Desde la carpeta del proyecto:

```sh
npm run build
npm start
```

Abre **http://127.0.0.1:4180**. El servidor crea la base de datos local en `.data/`. Abrir el HTML directamente o usar Live Server/GitHub Pages permite mostrar archivos, pero no ejecutar las cuentas ni sus permisos.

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

El asistente solicita usuario, DNI, correo y contraseña; la contraseña se introduce sin mostrarla. No hay cuentas administrativas ni contraseñas predeterminadas en producción. Usa el mismo directorio de datos y la misma clave que el servidor. La cuenta administradora se identifica al iniciar sesión y accede a `/pages/admin.html`.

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
- `server/`: HTTP, permisos, sesiones, validación y persistencia SQLite.
- `tests/`: pruebas de integración con datos sintéticos y una base temporal, y validación del armado.
- `.data/`: base, clave local y datos privados; excluido de Git y del servidor de archivos públicos.

Edita los módulos y ejecuta `npm run build`. Las páginas finales y `assets/css/style.css` se generan automáticamente. Las plantillas `public-*` conservan las páginas públicas actuales; `assets/css/public-integration.css` externaliza sus atributos de estilo y adapta la navegación a las cuentas.

```sh
node scripts/build.cjs --check
npm test
```

## Seguridad y alojamiento

Los permisos se comprueban en el servidor tanto para las páginas privadas como para las API. Las contraseñas usan scrypt con sal individual; las sesiones utilizan tokens aleatorios en cookies HttpOnly/SameSite y protección CSRF. El registro no guarda el DNI completo: utiliza un HMAC con clave y los últimos cuatro dígitos. El contenido de los reclamos se cifra con AES-256-GCM; los documentos se devuelven enmascarados. Se limitan los intentos de acceso y los archivos internos no se sirven como contenido público.

Para publicar las funciones necesitas un alojamiento que ejecute Node.js, HTTPS y almacenamiento persistente para SQLite. GitHub conserva el código; GitHub Pages por sí solo no ejecuta este servidor.

Usa `.env.example` como referencia y configura:

- `NODE_ENV=production`.
- `APP_ORIGIN`: origen HTTPS real, sin ruta ni barra final. El proxy debe conservar el encabezado Host.
- `HOTEL_DATA_KEY`: clave secreta hexadecimal de 64 caracteres, generada con `crypto.randomBytes(32)`. No la publiques ni la cambies sin migrar los datos existentes.
- `HOTEL_DATA_DIR`: directorio privado y persistente para la base.
- `HOST` y `PORT`: interfaz y puerto del proceso, según el alojamiento.

Si guardas la configuración en `.env`, puedes iniciar con `node --env-file=.env server/index.cjs`; el archivo está excluido de Git. En desarrollo se genera una clave privada local. Conserva la clave junto con una copia de seguridad de la base: los reclamos cifrados dependen de ella. Esta versión usa una base local y debe ejecutarse con una sola instancia de la aplicación y su volumen persistente.

Documentación de referencia: [SQLite en Node.js 24](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) y [criptografía en Node.js 24](https://nodejs.org/docs/latest-v24.x/api/crypto.html).
