# Lupa Visiotech en AjaxCalc

La lupa busca en el CSV original de Visiotech, sin el filtro de «Rápido». No pide un archivo. Solo añade la línea al presupuesto abierto; no importa productos ni crea familias.

## Activación

1. En el proyecto AjaxCalc de Netlify, configurar `VISIOTECH_CSV_URL` con la URL activa del CSV original de Visiotech y `VISIOTECH_LUPA_ACCESS_KEY` con una clave aleatoria de 32–256 caracteres. Las dos variables deben estar disponibles en **Functions** para producción. No guardarlas en Git, URLs de prueba ni mensajes. Si una credencial quedó expuesta, usar la sustituta; no reutilizar la antigua.
2. Una vez configuradas, desplegar en la rama habitual. Sin esas variables el endpoint no consulta al proveedor y queda deshabilitado. La consulta de la lupa no modifica el catálogo filtrado.
3. En «Lupa Visiotech» introducir la clave de acceso (no es el token del proveedor), buscar por parte de la referencia y confirmar una línea. La clave permanece solo en la memoria de la página. La consulta solo se llama al pulsar «Buscar». La copia del CSV se reutiliza hasta 48 h **por instancia**; un arranque frío de Netlify puede volver a descargarla.
4. Comprobar que una consulta sin clave recibe 401 cuando está configurado. No se envían el archivo completo, su URL ni costes netos. No cambia el esquema de presupuestos ni los flujos existentes.
