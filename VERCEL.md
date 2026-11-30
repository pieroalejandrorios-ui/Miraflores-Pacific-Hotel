# Desplegar Miraflores Pacific Hotel en Vercel

## Configuración del proyecto

- Repositorio: `pieroalejandrorios-ui/Miraflores-Pacific-Hotel`.
- Rama preparada: `codex/roles-reservas-2026-11-29` (PR #1).
- Root Directory: raíz del repositorio, sin subcarpeta.
- Framework Preset: Other.
- Node.js: 24.x.
- Install Command: `npm ci`.
- Build Command: `npm run build:vercel`.
- Output Directory: no establecer; el script produce la Build Output API en `.vercel/output`.
- Región de la función: `iad1`.

Los ajustes de compilación están en `vercel.json`. Importa esta rama o selecciónala como Production Branch si quieres desplegar la versión del PR antes de integrarla en main. No despliegues la main antigua esperando encontrar los cambios del PR.

## Variables privadas

Configura para Production y Preview:

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | URI del rol `miraflores_app` a través del Session Pooler de Supabase. |
| `HOTEL_DATA_KEY` | La misma clave de 64 caracteres hexadecimales ya configurada localmente. |
| `NODE_ENV` | `production` |

Los valores privados ya están preparados en `.env.vercel` dentro de la copia local de trabajo. Ese archivo está excluido de Git y del despliegue: sus valores se cargan en la sección Environment Variables de Vercel, no se publican en el repositorio.

La conexión del Session Pooler fue verificada con TLS y validación del certificado:

- Host: `aws-0-us-east-2.pooler.supabase.com`.
- Puerto: `5432`.
- Usuario: `miraflores_app.nqifxjukfktwlknmscdr`.
- Base: `postgres`.

No añadas `sslmode` a la URI: el controlador usa el certificado público empaquetado y verifica el servidor. El pool queda limitado a una conexión por instancia en Vercel.

Vercel proporciona `VERCEL_URL` y `VERCEL_PROJECT_PRODUCTION_URL`. La aplicación acepta únicamente esos dominios exactos. Si añades un dominio personalizado, establece `APP_ORIGIN=https://tu-dominio` sin barra final. No necesitas configurar `PORT`, `HOST` ni `HOTEL_DATA_DIR` en Vercel.

## Protección de rutas

La compilación genera una sola función Node.js y dirige todas las rutas al servidor. Las páginas privadas están dentro del paquete de esa función; no se publican como archivos estáticos que puedan eludir la autenticación. El paquete no contiene `.env`, `.env.vercel`, `.data`, `.git` ni contraseñas de administradores.

La conexión se reutiliza entre solicitudes. Las sesiones, los límites de intentos, las reservas y los reclamos persisten en Supabase. El servidor no necesita escribir en el sistema de archivos del despliegue.

## Comprobación

```sh
npm ci
npm run build:vercel
npm test
node scripts/check-vercel-bundle.cjs
```

El último comando necesita el `.env.vercel` privado y verifica el paquete real contra Supabase sin crear usuarios de prueba.

Después del deploy, comprueba registro, inicio de sesión, cierre de sesión, reserva de hasta dos habitaciones, libro de reclamaciones y bloqueo del panel para usuarios normales. Crea el administrador desde tu terminal con `npm run create-admin`, usando la misma base Supabase y clave de datos. No hay una contraseña administrativa predeterminada.

Referencias: [Build Output API](https://vercel.com/docs/build-output-api), [funciones Node.js](https://vercel.com/docs/functions/runtimes/node-js), [variables de sistema](https://vercel.com/docs/environment-variables/system-environment-variables).
