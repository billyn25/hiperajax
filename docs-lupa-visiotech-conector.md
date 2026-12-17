# Lupa Visiotech en AjaxCalc

La lupa busca en el CSV original de Visiotech, sin el filtro de «Rápido». No pide un archivo. Solo añade la línea al presupuesto abierto; no importa productos ni crea familias.

## Activación

1. Configurar `VISIOTECH_LUPA_ACCESS_KEY` (clave aleatoria de 32–256 caracteres) en Netlify, disponible para Functions en Production. La lupa reusa la URL que ya resuelve el conector en servidor, sin utilizar su salida con filtro Ajax. No modificar la configuración de origen para activar la lupa. La URL y las claves nunca forman parte de la respuesta.
2. Desplegar la rama habitual cuando esté configurado el acceso. Si falta la clave, la lupa no consulta al proveedor. Si se rota la credencial antigua, Netlify admite la URL nueva mediante `VISIOTECH_CSV_URL` con el comportamiento ya existente.
3. En «Lupa Visiotech» introducir la clave de acceso (no es el token del proveedor), buscar por parte de la referencia y confirmar una línea. La clave permanece solo en la memoria de la página. La consulta solo se llama al pulsar «Buscar». La copia del CSV se reutiliza hasta 48 h **por instancia**; un arranque frío de Netlify puede volver a descargarla.
4. Comprobar que una consulta sin clave recibe 401 cuando está configurado. No se envían el archivo completo, su URL ni costes netos. No cambia el esquema de presupuestos ni los flujos existentes.
