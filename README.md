# Mi despensa

Dirección: https://despensa-casa.github.io/

App del almacén de casa: web instalable, sin framework ni compilación, con los datos en una hoja privada de Google.

**Este repositorio es público.** Nada de datos reales, nombres, correos ni claves. Los ejemplos de las pruebas son inventados.

| Archivo | Qué hace |
| --- | --- |
| `src/app.js` | Arranque, navegación, acciones y escáner |
| `src/vistas.js`, `src/hojas.js` | Las secciones, y las fichas y formularios. Solo pintan |
| `src/envases.js`, `src/iconos.js` | Dibujos |
| `src/inventario.js`, `src/compras.js`, `src/reservas.js`, `src/catalogo.js` | Reglas: lotes, historial, compras, mínimos, avisos y fichas |
| `src/datos.js` | Lo que usan las pantallas para leer y cambiar datos, y copias de seguridad |
| `src/almacen.js` | Estado, cola de cambios, envío y lectura de lo nuevo |
| `src/registros.js` | Modelo de la hoja y cómo se aplica cada cambio |
| `src/hoja.js`, `src/api.js` | Google Sheets y Drive |
| `src/sesion.js`, `src/google.js` | Entrar, abrir la hoja, invitar y mantenerla al día |
| `src/tema.js` | Claro, oscuro o como el móvil (se guarda en cada móvil) |
| `src/familias.js` | Lo mismo de varias marcas, junto: grupos y propuestas según el nombre; y qué hay parecido a lo recién escaneado (`similar`) |
| `src/copia.js` | Copia en el móvil, para abrir sin conexión |
| `src/tabla.js`, `src/nutricion.js` | Leer la tabla nutricional de una foto, en el propio móvil |
| `src/openfood.js`, `src/lectores.js` | Open Food Facts, y cámara con luz |

## La hoja

- `Cambios`: el diario. Solo se añaden filas; el estado sale de aplicarlas en orden. Las unidades de un lote van como sumas y restas. No ordenar ni borrar filas.
- `Existencias`: tabla para leer a simple vista. La escribe la app y nunca la lee.
- `Fotos`: fotos propias, reducidas para caber en una celda.
- `Config`: tipo y versión.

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

Letra Baloo 2 (SIL OFL 1.1) @zxing/library 0.21.3 (MIT) y tesseract.js 7.0.0 (Apache 2.0) con sus datos de alemán, con sus licencias al lado. Datos y fotos de Open Food Facts (ODbL, CC BY-SA).
