# Mi despensa

Dirección: https://despensa-casa.github.io/

Prueba pequeña de la app del almacén de casa: web instalable, sin framework ni compilación, con los datos en una hoja privada de Google.

**Este repositorio es público.** Nada de datos reales, nombres, correos ni claves. Los ejemplos de las pruebas son inventados.

| Archivo | Qué hace |
| --- | --- |
| `src/google.js` | Sesión de Google (permiso en memoria) y ventana para elegir la hoja |
| `src/hoja.js` | Leer, añadir filas y compartir. Nunca cambia ni borra filas |
| `src/registros.js` | Modelo de la hoja y cálculo de existencias |
| `src/almacen.js` | Estado, cambios pendientes y envío |
| `src/copia.js` | Copia en el móvil, para abrir sin conexión |
| `src/openfood.js` | Consulta en directo a Open Food Facts |
| `src/lectores.js` | Lector de códigos con cámara o foto |
| `src/pruebas.js` | Lista de comprobaciones de esta versión |

- Pruebas: `npm test` (Node 22, sin dependencias).
- Tras cambiar un archivo: `npm run version`. Si es nuevo, añádelo antes a la lista de `sw.js`.
- Si la app necesita otra web, hay que añadirla en `Content-Security-Policy`, en `index.html`.

## Enlace de invitación

`…/#hoja=<id>` lleva el identificador de la hoja. No da acceso: antes hay que compartirla con ese correo, cosa que hace «Invitar a la familia». La primera vez Google enseña solo esa hoja y la persona la confirma, que es lo que da permiso a la app con `drive.file`.

## Configurar Google

1. Proyecto en Google Cloud con Google Sheets API, Google Drive API y Google Picker API.
2. Google Auth Platform: público «Externo», solo el permiso `https://www.googleapis.com/auth/drive.file`. Mientras esté «En pruebas», cada correo tiene que figurar como usuario de prueba.
3. Cliente «Aplicación web» con la dirección de la app como origen de JavaScript, sin ruta.
4. Copiar el ID de cliente en `src/config.js`. Es público; el secreto no se usa.

## Terceros

Letra Baloo 2 (SIL OFL 1.1) y @zxing/library 0.21.3 (MIT), con sus licencias al lado. Datos y fotos de Open Food Facts (ODbL, CC BY-SA).
