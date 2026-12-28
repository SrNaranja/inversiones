# Inversiones · beta para HAOS

Solo para ensayos con datos ficticios. El primer arranque crea una base vacía. La web conserva las funciones de demostración de la 0.10.

## Primer ensayo en un HAOS desechable

1. Cuando esté disponible el repositorio aprobado, añádelo en la tienda de aplicaciones e instala Inversiones. La compilación necesita la imagen Python 3.13 Alpine. Arquitecturas previstas amd64 y aarch64.
2. En la configuración de la aplicación, indica en `usuario_id` el identificador del usuario autorizado de Home Assistant (32 caracteres hexadecimales en minúscula). Activa `inicializar` solo para el primer arranque en una instalación vacía. Guarda e inicia.
3. Abre la interfaz desde Home Assistant. Desactiva `inicializar`, guarda y reinicia. Comprueba que otro usuario recibe una denegación incluso al solicitar la API o descargar un ejemplo.
4. Importa únicamente el ejemplo ficticio. Anota el cierre y verifica que se conserva tras dos reinicios.

El servidor solo admite en modo HA solicitudes de Supervisor desde 172.30.32.2 con una única cabecera X-Remote-User-Id coincidente. Ingress elimina el prefijo variable. El puerto 8099 queda dentro de la red de aplicaciones. Si falla el acceso, comprueba el identificador y la compatibilidad de Supervisor con esa cabecera. Mantén las restricciones.

## Mostrar la aplicación

Pulsa **Ver demo** en la cabecera y comprueba que aparece **Demo · 3 años** antes de compartir pantalla. El ejemplo funciona en memoria. Al recargar se descartan sus cambios. Para volver, pulsa **Salir de demo** y confirma **Mostrar mis datos** cuando hayas dejado de compartir.

El modo de presentación se aplica a la pestaña actual. Otras pestañas o dispositivos pueden mostrar el histórico guardado. Cualquier persona que controle la sesión puede salir de la demo. Sigue usando solo datos ficticios en esta beta.

**Importar CSV** abre directamente el importador en la vista habitual. Para enseñar la aplicación basta con **Ver demo**.

## Actualizar y recuperar

Conserva el origen, la rama y el identificador de aplicación `inversiones`. Antes de actualizar, detén la aplicación y crea una copia de Home Assistant que incluya la aplicación y sus datos. Conserva también la versión compatible. Actualiza desde Home Assistant y comprueba el cierre y los permisos tras el reinicio. El esquema SQLite sigue en la versión 5. Las migraciones desde versiones anteriores generan una copia local previa.

La base reside en `/data/inversiones.sqlite3`. Si falta o es incompatible, detén la aplicación y restaura la copia con sus opciones y la versión correspondiente en una instancia de prueba. Verifica el histórico antes de seguir. Evita reinicializar o volver a importar. La recuperación mediante Supervisor queda pendiente de ensayo físico.

La web independiente sigue arrancando desde la raíz con las instrucciones del README. Conserva los enlaces simbólicos al extraer el código o ejecuta directamente `python inversiones/servidor.py` con los mismos argumentos de demostración.
