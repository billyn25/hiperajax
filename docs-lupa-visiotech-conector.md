# Lupa Visiotech · conector privado

Esta rama no sustituye la versión publicada. La lupa lee todas las familias del CSV original sin tocar el filtro de «Rápido». Solo añade la línea al presupuesto abierto; no importa productos ni crea familias.

## Activación en un despliegue de prueba

1. En Netlify, para el contexto de la rama de prueba, configurar `VISIOTECH_CSV_URL` con la URL activa del conector y `VISIOTECH_LUPA_ACCESS_KEY` con una clave aleatoria de 32–256 caracteres. Las dos variables deben estar disponibles en **Functions**. No guardarlas en Git, en URLs de prueba ni en mensajes. Si la credencial antigua quedó expuesta, usar la sustituta; no reutilizar la antigua para la prueba.
2. Desplegar la rama sin cambiar la rama de producción. Sin esas variables el endpoint no consulta al proveedor y queda deshabilitado. La selección de archivo local sigue disponible.
3. En «Lupa Visiotech» introducir la clave de acceso (no es el token del proveedor), buscar por parte de la referencia y confirmar una línea. La clave permanece solo en la memoria de la página. La consulta no pide nada al escribir; solo se llama al pulsar «Buscar». La copia del CSV se reutiliza hasta 48 h **por instancia**; un arranque frío de Netlify puede volver a descargarla.
4. Comprobar que una consulta sin clave recibe 401 cuando está configurado. No se envían el archivo completo, su URL ni costes netos por el modo conector. El modo de archivo local conserva sus campos; no cambia el esquema de presupuestos ni los flujos existentes.

[Variables de entorno para Functions de Netlify](https://docs.netlify.com/build/functions/environment-variables/)
