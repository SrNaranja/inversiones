# Inversiones · 1.0.1 para HAOS

La aplicación abre la cartera privada del usuario autorizado. **Ver demo** carga tres años de datos ficticios en memoria.

## Datos e informes

**Estado de los datos** revisa el histórico importado hasta el mes seleccionado. Pulsa un mes para abrir el Resumen o el estado de las cuentas para revisar sus saldos. La tabla separa la cobertura de inversiones de la patrimonial. Los avisos bancarios se agrupan en un desplegable y cada indicador provisional explica su motivo. Un guion indica que no había posiciones abiertas en ese grupo. Un saldo anterior procede de otro mes y un saldo interpolado se estima entre dos observaciones.

La antigüedad de cada precio se mide hasta el final del mes elegido o hasta la fecha de consulta en Actual. Los indicadores se evalúan desde el inicio. La TWR estricta solo se calcula para cierres con valoraciones suficientes. El diagnóstico no puede detectar operaciones o cuentas que nunca se hayan registrado.

**Importar** reúne el CSV mensual, el histórico, precios y saldos. También se abre desde **Importar CSV** en la cabecera. **Informes** conserva la copia y las descargas del mes seleccionado. Consulta el histórico y revisa traspasos en **Movimientos**.

## Periodo y gráficos

El periodo de Resumen, Inversiones, Rentabilidad y Patrimonio general se recuerda en el mismo navegador si permite almacenamiento local. El selector superior fija la fecha de consulta de los saldos y posiciones. Las gráficas y los indicadores de periodo utilizan el intervalo elegido hasta esa fecha. El detalle de un activo permite explorar otro periodo temporalmente.

En Resumen la comparación usa el mes de consulta y el inmediatamente anterior. El cambio del beneficio compara ambos resultados mensuales. Sin una base positiva se muestra únicamente la diferencia en euros. Las aportaciones netas y el resultado explican el cambio de valor de las inversiones.

En Inversiones combina grupo, tipo y activos marcados. El gráfico compara el coste de las posiciones abiertas con su valor de mercado en cada fecha. La rentabilidad enlaza las tasas mensuales de la cartera. Para una selección divide el resultado conjunto de cada mes entre la valoración inicial más las entradas de los activos seleccionados, incluidos traspasos de entrada. Es una aproximación. Los meses sin posición antes de la primera compra quedan en blanco. La línea gris discontinua identifica la serie de comparación y el tramo final punteado indica el mes en curso.

## Grupos de inversiones

En **Inversiones**, pulsa la cabecera de cada grupo para plegar su tabla. La rentabilidad de cada grupo divide su plusvalía latente entre el coste de sus posiciones abiertas. Si falta una valoración, el resultado del grupo queda pendiente. Puedes marcar posiciones de varios grupos para ver sus indicadores conjuntos.

En **Patrimonio → Distribución**, combina los grupos con posiciones abiertas y los ahorros líquidos. El nombre inicial de las carteras gestionadas es «Carteras gestionadas». Se respetan los nombres guardados. Mantén al menos un grupo activo. El efectivo en tránsito solo aparece con los cuatro grupos activos. Los filtros no afectan al Resumen ni al riesgo. Revisa las sugerencias de Oro y Criptoactivos por nombre. La clase que guardes por ISIN tiene prioridad.

**Riesgo patrimonial** simula pérdidas simultáneas del 5 % en renta fija, 25 % en renta variable, 15 % en oro y 50 % en criptoactivos. Las cuentas conservan su saldo. Se muestra cuánto quedaría con y sin cuentas. La nota sube un nivel al superar cada umbral de pérdida del 5 %, 10 %, 15 % y 20 %. La desviación de los objetivos de tres clases sigue pendiente cuando hay oro o criptoactivos.

## Actualización desde betas anteriores

Mantén la copia previa de Home Assistant al pulsar **Actualizar**. No hace falta reinstalar, quitar cuentas, revertir lotes ni cambiar opciones. Al arrancar, una cartera personal ya creada conserva su histórico y ajustes. Si usabas la cartera de pruebas, la aplicación comprueba la copia SQLite en `/data/inversiones.pruebas.sqlite3` antes de retirar los lotes y saldos de prueba de la vista normal. El plan se conserva. Si el nombre ya existe, se añade un número. Si falla la copia o se detectan datos sin identificar, el arranque se detiene. Consulta Registro.

El respaldo local permanece dentro de los datos de la aplicación. Conserva además una copia externa de Home Assistant. Para volver a consultar el estado de prueba anterior, restaura la copia previa con la versión anterior en una instancia aislada.

## Primera instalación

Instala Inversiones desde la tienda de aplicaciones con el repositorio https://github.com/SrNaranja/inversiones. En Configuración indica en `usuario_id` el identificador de usuario de Home Assistant (32 caracteres hexadecimales en minúscula). Guarda e inicia. La base se crea vacía automáticamente solo en una instalación nueva.

## Conciliar traspasos internos

En **Movimientos → Actual**, revisa el origen, el destino, las fechas y los importes de cada traspaso. **Marcar como revisada** conserva la diferencia pendiente. Para asumirla, pulsa **Aceptar diferencia y conciliar** y confirma cada caso por separado. La aplicación conserva los importes originales y la fecha de aceptación. Si cambia alguna de las operaciones, la aceptación anterior deja de aplicarse.

El importe enviado queda en tránsito hasta la entrada. Entonces se cancela por completo y la diferencia queda reflejada en el resultado de la cartera, sin generar aportaciones ni retiradas externas. El aviso corresponde al mes de entrada. La TWR acumulada que incluya ese mes requiere conciliación y precios suficientes en las fechas de los flujos.

Los cierres vigentes se conservan. Puedes deshacer la decisión desde **Movimientos → Traspasos conciliados → Reabrir conciliación**. Los traspasos sin pareja requieren completar las operaciones.

## Cerrar el histórico

En **Datos e informes → Estado de los datos → Cerrar histórico**, revisa todos los meses anteriores sin cierre vigente, independientemente del periodo seleccionado. Si solo queda un mes, el botón indica **Cerrar mes**. La consulta no guarda cambios. Despliega cada mes para ver los saldos, los importes y los motivos. Comprueba con tus extractos que estén todas las operaciones y cuentas.

- **Verificado** indica que cuadran las participaciones, los flujos externos, la valoración con efectivo en tránsito, el patrimonio y el beneficio mensual.
- **Con avisos** permite confirmar tras revisar, por ejemplo, ejecuciones similares con distinta referencia, diferencias entre importes de traspasos o precios de más de siete días al cierre. Un traspaso con diferencia puede mantener los indicadores provisionales.
- **Bloqueado** requiere corregir los datos. Revisa las referencias duplicadas, los precios ausentes, los traspasos sin pareja, los descuadres y los saldos ausentes o interpolados. Si la cuenta está a cero, confírmalo en Cuentas.

La casilla y el botón final confirman juntos los meses verificados y los que tienen avisos. El cierre aplica la selección de saldos de cada mes. Cuando solo hay saldos importados se aceptan directamente y conservan el vínculo con el lote. El mes en curso y los cierres vigentes quedan fuera. Si cambian los datos durante la revisión, recarga y vuelve a comprobarlos.

## Actual y cierres mensuales

**Actual** abre la cartera con las participaciones importadas, los precios más recientes disponibles y los últimos saldos conocidos. Revisa la fecha del último movimiento antes de valorar. Si faltan operaciones, importa primero el CSV. Un saldo de otro mes aparece identificado y no sustituye al saldo de cierre. El tramo final discontinuo es una estimación.

**Actualizar precios** consulta bajo demanda los fondos por ISIN en Finect y los cotizados de Xetra y Madrid por símbolo y mercado en Yahoo Finance. Financial Times sirve como alternativa si la fuente principal falla o devuelve un precio anterior al conocido. El proveedor recibe el identificador público y puede ver la IP de salida. No se envían saldos, importes, participaciones ni credenciales. No hay consultas periódicas.

La consulta solo cambia Actual. Revisa que el ticker y el mercado del CSV correspondan a la clase correcta. Usa XETR o XETRA para Xetra y XMAD o MADRID para Madrid. Las respuestas deben coincidir con la ficha solicitada, estar en EUR y tener fecha válida y precio positivo. La cotización puede tener retraso. Si falla la consulta se conserva el último precio conocido. El CSV prevalece a igualdad de fecha.

**Cerrar mes** está disponible en Resumen para meses anteriores con histórico. Elige el mes después de importar sus movimientos. Revisa los precios de cada posición. Si faltan, **Buscar precios del mes** consulta Finect y comprueba también los precios conservados de ese mes. Si encuentra candidatos, abre la revisión del lote. Un candidato puede ser de mitad de mes. Verifica que sea el último VL publicado para ese mes antes de importarlo. Si falta o es anterior, usa **Importar CSV → Opciones avanzadas → Precios**. Una ficha actual no garantiza acceso a precios pasados.

Introduce los saldos del mes en **Patrimonio → Cuentas** o confirma explícitamente un saldo cero. Vuelve a **Resumen → Cerrar mes**, revisa la información y confirma. Si quedan diferencias sin conciliar entre las ramas de un traspaso, el cierre queda identificado con avisos y los resultados siguen siendo provisionales. Un traspaso sin pareja impide el cierre. Los cambios posteriores que modifiquen el cierre o sus saldos requieren volver a revisarlo. Las versiones anteriores se conservan en SQLite.

## Importar

Abre **Importar CSV → Elegir archivo**. Selecciona un histórico o un mes en el formato de 17 o 24 columnas de las instrucciones de Dot. Revisa la vista previa y confirma solo si los movimientos y avisos cuadran. Los históricos pueden incluir varios meses. Reserva los nombres MyInvestor-AAAA-MM.csv para un único mes. Para precios en archivo separado o datos fiscales utiliza Opciones avanzadas.

La aplicación valida el formato y el dígito de control del ISIN. Contrasta los importes con tus justificantes. El CSV ampliado permite importar acciones, ETF, ETC, ETP y la cartera Metal. Consulta la cabecera en Instrucciones comunes. Importa por CSV la valoración de Metal, los cierres de cotizados y las cotizaciones de mercados no cubiertos, con FX de la misma fecha si cotizan en otra divisa. Conserva los movimientos de los activos vendidos y los cierres de los meses en que estaban abiertos.

En Inversiones filtra por tipo o marca varias filas. La selección muestra resultados desde la entrada de cada activo hasta la valoración elegida. Incluye cerrados para sumar también valores vendidos. Los traspasos se cuentan como flujos de cada activo. Para Metal registra únicamente aportaciones y retiradas externas y el valor total publicado. La ficha distingue lo transferido de lo invertido según el informe.

En Cuentas se interpolan linealmente los meses sin saldo entre dos datos reales con el mismo nombre y tipo. Una nueva edición manual vuelve a tener prioridad sobre el CSV. Un saldo estimado no se guarda como real. Revisa y guarda los saldos reales del mes en Cuentas antes de cerrar. Los saldos no intervienen en la TIR.

 Los índices de comparación siguen simulados. Sin precios de cierre pueden quedar valoraciones pendientes. Evita datos del titular o números de cuenta. Protege los CSV, informes y copias.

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

1. En una instalación de ensayo con registros sintéticos compatibles con el modo privado, anota las operaciones, el cierre y los saldos. Confirma la versión y comprueba que otro usuario no puede abrir el panel.
2. Detén Inversiones para obtener una copia en reposo. En Ajustes → Sistema → Copias de seguridad crea una copia que incluya Inversiones y sus datos. Comprueba el destino, la fecha y el acceso a la clave de recuperación. Vuelve a iniciar la aplicación.
3. En una instancia HAOS desechable y aislada restaura únicamente Inversiones desde esa copia. Utiliza el mismo repositorio y versión. Si cambia el usuario, configura su identificador de prueba antes del arranque. Evita restaurar encima de tu instalación habitual.
4. Abre el panel y compara el cierre, los movimientos y las cuentas. Reinicia y repite. Detente si hay discrepancias. La prueba en Docker no cubre la recuperación con Supervisor.

## Grupos, categorías y saldos

En **Inversiones → Editar grupos** puedes renombrar grupos, crear uno y asignarle activos. El grupo se usa para los subtotales y los filtros de distribución. El tipo original sigue determinando cómo se actualiza el precio.

En **Patrimonio → Distribución → Editar categorías** puedes renombrar las categorías o añadir una. Usa **Repartir %** para un activo mixto. La suma debe ser 100 %. Para quitar el reparto basta elegir una categoría en el selector. Los cambios se aplican a todo el histórico. El riesgo se pondera con las caídas de las clases originales. Queda pendiente cuando hay importes en categorías nuevas sin escenario definido.

En la cartera privada usa **Datos e informes → Importar CSV** con el archivo de saldos descrito en Instrucciones comunes. Revisa las fechas e importes antes de confirmar. Si los saldos difieren, revisa las dos listas completas del mes. Elige **Mantener manuales** (por defecto) o **Usar importados**. La elección se guarda con el lote y se puede revertir junto con él. Comprueba los alias, los tipos y los importes de cada cuenta. Si coinciden, no hay aviso. El gráfico requiere meses con valoración de inversiones. Si solo aportas una cuenta, faltarán las demás en el total. La interpolación solo cubre huecos entre dos saldos conocidos del mismo nombre y tipo.
