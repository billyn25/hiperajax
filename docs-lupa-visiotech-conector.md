# Visiotech en AjaxCalc

El botón Visiotech, junto a Explorer, busca en el CSV original de todas las familias. No pasa por el filtro de «Rápido». La consulta añade solo la línea escogida al presupuesto abierto; no importa productos ni crea familias.

De momento no requiere clave propia. La consulta abierta muestra referencias, descripción, familia y PVP de venta al público; no devuelve coste neto, número de unidades, URL del proveedor ni el CSV completo. La disponibilidad se muestra como etiqueta derivada del stock de origen. Cada búsqueda explícita devuelve un máximo de 25 coincidencias. Una futura autenticación de toda la aplicación deberá proteger también este servicio.

El servidor lee el CSV original por bloques para no agotar la memoria. Reutiliza el origen ya configurado por el conector existente, incluidas las redirecciones seguras dentro del mismo origen. Una instancia caliente conserva el índice en memoria hasta 48 horas. Las credenciales de origen nunca se devuelven al navegador.
