# Inversiones · beta para HAOS

La beta arranca en pruebas con una base vacía. Mantén datos_personales desactivado durante la actualización y las pruebas de recuperación. La versión aparece junto al título, también en la demo.

## Primer ensayo en un HAOS desechable

1. Cuando esté disponible el repositorio aprobado, añádelo en la tienda de aplicaciones e instala Inversiones. La compilación necesita la imagen Python 3.13 Alpine. Arquitecturas previstas amd64 y aarch64.
2. En la configuración de la aplicación, indica en `usuario_id` el identificador del usuario autorizado de Home Assistant (32 caracteres hexadecimales en minúscula). Activa `inicializar` solo para el primer arranque en una instalación vacía. Guarda e inicia.
3. Abre la interfaz desde Home Assistant. Desactiva `inicializar`, guarda y reinicia. Comprueba que otro usuario recibe una denegación incluso al solicitar la API o descargar un ejemplo.
4. Importa únicamente el ejemplo ficticio. Anota el cierre y verifica que se conserva tras dos reinicios.

El servidor solo admite en modo HA solicitudes de Supervisor desde 172.30.32.2 con una única cabecera X-Remote-User-Id coincidente. Ingress elimina el prefijo variable. El puerto 8099 queda dentro de la red de aplicaciones. Si falla el acceso, comprueba el identificador y la compatibilidad de Supervisor con esa cabecera. Mantén las restricciones.

## Mostrar la aplicación

Pulsa **Ver demo** en la cabecera y comprueba que aparece **Demo · 3 años** antes de compartir pantalla. El ejemplo funciona en memoria. Al recargar se descartan sus cambios. Para volver, pulsa **Salir de demo** y confirma **Mostrar mis datos** cuando hayas dejado de compartir.

El modo de presentación se aplica a la pestaña actual. Otras pestañas o dispositivos pueden mostrar el histórico guardado. Cualquier persona que controle la sesión puede salir de la demo.

**Importar CSV** abre directamente el importador en la vista habitual. Para enseñar la aplicación basta con **Ver demo**.

## Actualizar y recuperar

Conserva el origen, la rama y el identificador de aplicación `inversiones`. Antes de actualizar, detén la aplicación y crea una copia de Home Assistant que incluya la aplicación y sus datos. Conserva también la versión compatible. Actualiza desde Home Assistant y comprueba el cierre y los permisos tras el reinicio. El esquema SQLite sigue en la versión 5. Las migraciones desde versiones anteriores generan una copia local previa.

La base reside en `/data/inversiones.sqlite3`. Si falta o es incompatible, detén la aplicación y restaura la copia con sus opciones y la versión correspondiente en una instancia de prueba. Verifica el histórico antes de seguir. Evita reinicializar o volver a importar. La recuperación mediante Supervisor queda pendiente de ensayo físico.

La web independiente sigue arrancando desde la raíz con las instrucciones del README. Conserva los enlaces simbólicos al extraer el código o ejecuta directamente `python inversiones/servidor.py` con los mismos argumentos de demostración.

## Comprobar la recuperación antes de usar datos personales

1. Con datos ficticios, anota las operaciones, el cierre y los saldos. Confirma la versión y comprueba que otro usuario no puede abrir el panel.
2. Detén Inversiones para obtener una copia en reposo. En Ajustes → Sistema → Copias de seguridad crea una copia que incluya Inversiones y sus datos. Comprueba el destino, la fecha y el acceso a la clave de recuperación. Vuelve a iniciar la aplicación.
3. En una instancia HAOS desechable y aislada restaura únicamente Inversiones desde esa copia. Utiliza el mismo repositorio y versión. Si cambia el usuario, configura su identificador de prueba antes del arranque. Deja inicializar desactivado. Evita restaurar encima de tu instalación habitual.
4. Abre el panel y compara el cierre, los movimientos y las cuentas. Reinicia y repite. Detente si hay discrepancias. La prueba en Docker no cubre la recuperación con Supervisor.

## Activar la cartera privada tras verificar la copia

La actualización conserva las pruebas. Para pasar voluntariamente a datos personales, guarda primero una copia recuperable. En modo de pruebas quita los saldos ficticios de cada mes desde Patrimonio → Cuentas → Editar → Quitar del mes. Después revierte los lotes de prueba, del último al primero, desde Importar CSV. Revisa cada confirmación. Se conserva el historial de reversiones en SQLite. El plan configurado se mantiene.

Activa **datos_personales** en la configuración de Inversiones, guarda y reinicia. Si quedan pruebas activas, la aplicación se detendrá. Desactiva la opción y revisa el registro. Una vez confirmado el primer lote privado, mantén la opción activada. Para demostrar la aplicación usa **Ver demo**. No vuelvas a instalar una versión anterior sobre la base privada.

Comprueba que ves **Cartera privada**. Usa el CSV de 17 columnas de las instrucciones de Dot. Para varios meses utiliza Opciones avanzadas. La aplicación valida la estructura y el dígito de control del ISIN, sin verificar la existencia del instrumento ni cotejar importes con el banco. Solo se calculan posiciones de fondos en euros. Las otras series de cierre se archivan aparte. Los índices de comparación siguen simulados. No incluyas identificadores bancarios ni datos del titular. El archivo, los informes exportados y las copias contienen información sensible.
