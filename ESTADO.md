# Inversiones · 1.0.1

- Periodo compartido entre Resumen, Inversiones, Rentabilidad y Patrimonio, guardado en el navegador.
- Gráficas de capital invertido, valor de mercado y rentabilidad enlazada por grupo, tipo y selección de activos. Comparativa mensual en Resumen.
- Elección reversible de saldos manuales o importados por mes. Vista previa del resultado y patrimonio antes del cierre.
- Grupos vacíos ocultos en la distribución, nombres genéricos para carteras gestionadas y conservación de las etiquetas personalizadas.
- Conciliación reversible de diferencias entre traspasos internos desde Movimientos. Se mantienen los justificantes originales, las revisiones y los cierres vigentes.
- El aviso mensual se limita al mes de entrada. La TWR vuelve a calcularse al conciliar si hay precios suficientes.
- Actualización sin migración ni reimportación. Las revisiones anteriores requieren aceptación expresa.
- Pruebas en Cloud con datos ficticios. Portabilidad, 18 pruebas de importación y HA simulado con reapertura, recarga y restauración en otra carpeta. Pendiente de prueba en HAOS físico.

# Inversiones · 1.0.0

- Datos e informes permite auditar y cerrar en conjunto los meses anteriores con confirmación explícita. Conserva las revisiones, respeta los saldos manuales y admite saldos importados.
- Los traspasos revisados dejan de generar avisos repetidos al importar. Las diferencias económicas se mantienen visibles en el histórico.
- Editar grupos se sitúa junto a Actualizar precios. La distribución parcial muestra porcentajes sobre importes conocidos y se sugiere renta variable para MSCI ACWI.
- Actualización sobre la instalación existente con copia de seguridad. Sin migración, dependencias ni rutas nuevas.
- Comprobado en Cloud con datos ficticios. Portabilidad, 16 pruebas de importación y HA simulado con Chromium, actualización y restauración en otra carpeta. Pendiente de prueba en HAOS físico.

# Inversiones · 0.11.0-beta.20

- Importación de saldos históricos con vista previa y reversión. Se omiten estimaciones y saldos provisionales.
- Grupos editables en Inversiones y categorías con reparto porcentual en Patrimonio.
- Actualiza con copia de seguridad. Se conserva SQLite sin migración ni nuevas dependencias. Pendiente de prueba en HAOS físico.

# Inversiones · 0.11.0-beta.19

- Actualizar precios consulta fondos y cotizados en EUR de Xetra y Madrid. Se incorporan Yahoo Finance y Financial Times. Metal y cierres de cotizados siguen por CSV.
- Datos e informes separa inversiones y patrimonio, agrupa avisos de cuentas y explica los indicadores provisionales.
- Actualiza con copia de seguridad. No se cambia el esquema ni se requiere reimportar.
- Pruebas Cloud con histórico ficticio, Ingress simulado, fallos de proveedores, migración y restauración. Consultas de muestra a fichas públicas. Pendiente probar en HAOS físico.

# Inversiones · 0.11.0-beta.18

- Datos e informes reúne Estado de los datos, Importar e Informes. Movimientos conserva el histórico y la revisión de traspasos.
- El diagnóstico muestra cobertura mensual, saldos, antigüedad y fuente de precios, incidencias con accesos directos e indicadores disponibles o pendientes.
- Actualiza con copia de seguridad. Se conservan los datos y la configuración sin reimportar.
- Pruebas Cloud con datos ficticios, navegación móvil, exportación, migración, restauración e Ingress simulado. Pendiente comprobar en HAOS físico.

# Inversiones · 0.11.0-beta.17

- Distribución permite activar o desactivar Ahorros líquidos independientemente de los tres grupos de inversiones.
- Riesgo incluye oro y criptoactivos, explica la escala y muestra el importe restante tras la caída simulada con y sin cuentas.
- Se conservan datos y configuración. Actualiza con copia de seguridad, sin reimportar.
- Verificado en Cloud con datos ficticios, filtros independientes, riesgo con y sin cuentas, actualización y restauración en otra carpeta. Pendiente probar en HAOS físico.

# Inversiones · 0.11.0-beta.16

- Inversiones agrupa fondos, cartera Metal y acciones y ETF en bloques desplegables. Los ETC y ETP se incluyen en el último grupo. Cada bloque muestra valor de mercado, capital invertido, plusvalía latente y rentabilidad.
- Patrimonio → Distribución permite combinar los tres grupos. Se añaden Oro y Criptoactivos. Se mantienen los datos guardados y el CSV anterior.
- Actualiza con copia de seguridad. No hace falta reimportar.
- Pruebas en Cloud con datos ficticios, Ingress simulado y restauración en otra carpeta. Pendiente comprobar en HAOS físico.

# Inversiones · 0.11.0-beta.15

- Se incorporan los cotizados, la cartera gestionada agregada, los filtros y KPI por selección, los saldos importados y la interpolación entre observaciones reales. Sin migración de esquema. CSV de 17 o 24 columnas.
- Los precios de cotizados, tipos de cambio y valoraciones de la cartera gestionada se importan por CSV. Finect solo consulta fondos. Los importes publicados de Metal se distinguen de los flujos transferidos.
- En Cloud se verificaron la lectura de la beta 14 sin reimportar, la importación mixta, selección, interpolación y restauración en otra carpeta con Ingress simulado y datos ficticios. Falta validar en HAOS físico.

# Inversiones · 0.11.0-beta.14

- Resumen muestra la rentabilidad simple de las posiciones abiertas al final del periodo. Rentabilidad conserva la acumulada enlazada. La guía explica las dos cifras. Sin cambios en los datos ni en la instalación.

# Inversiones · 0.11.0-beta.13

- Resumen y Rentabilidad comparten periodo de análisis. El selector de valoración fija el límite y la foto patrimonial. 12M incluye el mes seleccionado. YTD empieza en enero. Los intervalos personalizados se eligen por meses.
- La ficha de cada fondo hereda el periodo y permite cambiarlo localmente. Usa el cierre previo como apertura, calcula el beneficio y compara las tasas del intervalo. Por debajo de 365 días se muestran tasas efectivas.
- Pruebas de portabilidad, libro y HA simulado superadas con datos ficticios. Comprobados tres meses sin flujos, aportación intermedia y apertura ausente. Pendiente validar en HAOS físico.

# Inversiones · 0.11.0-beta.12

- TIR personal destacada, anualizada del fondo por precios y diferencia en puntos porcentuales. La ficha compara ambas tasas hasta el último VL o la salida. Se conserva la curva mensual enlazada.
- Se usa el precio de entrada si falta el VL inicial. La reinversión de dividendos registrados requiere importe bruto, unidades y VL en la fecha de operación. La guía recoge estas limitaciones.
- Pruebas de portabilidad, libro y HA simulado superadas con datos ficticios. Falta validar en HAOS físico.

# Inversiones · 0.11.0-beta.11

- Inversiones muestra rentabilidad acumulada sobre coste abierto, anualizada aproximada y TIR personal por fondo sin depender del índice. Las tasas anuales requieren al menos 365 días.
- Pulsa el fondo para ver su gráfica de rentabilidades mensuales enlazadas y seleccionar 3M, 6M, 1A, 3A o Inicio. La guía explica los cálculos.
- Se reutilizan los cálculos de retornos.js. Pruebas de portabilidad, libro y HA simulado superadas. Pendiente comprobar la versión en HAOS físico.

# Inversiones · 0.11.0-beta.10

- Movimientos incorpora búsqueda, filtros, ordenación y precio por unidad. Pulsa el fondo para ver la referencia. Puedes marcar diferencias como revisadas y reabrirlas sin modificar la contabilidad.
- Inversiones conserva fechas e importes en una línea, distingue los resultados por color y muestra las participaciones completas en la ficha.
- Patrimonio separa cuentas e inversiones por valor y peso. Distingue la distribución completa de la valoración provisional y explica cuándo faltan saldos para la gráfica.
- Las revisiones usan settings y revisions con la descripción exacta de la diferencia y ámbitos separados. No alteran importes ni cierres. Pruebas de portabilidad, libro y HA simulado superadas con datos ficticios. Falta validar en HAOS físico.

# Inversiones · 0.11.0-beta.9

- Coste medio ponderado por cartera e ISIN en el histórico y Actual. Las salidas retiran el coste proporcional. Ventas y traspasos se muestran por separado. Sin cambios en capital neto, TIR, TWR, fiscalidad ni almacenamiento.
- Guía de indicadores en Resumen, Inversiones y Rentabilidad. Las posiciones abiertas excluyen el dinero en tránsito.
- En Cloud pasan portabilidad, libro y ha con datos ficticios. Pendiente comprobar la versión en HAOS físico.

# Inversiones · 0.11.0-beta.8

- Se renumera la beta 7.1 para que Home Assistant detecte la actualización desde la beta 7.
- Se admite una única redirección HTTPS a la ficha de Finect del mismo ISIN. Se conserva el último precio cuando falla la consulta. Sin migración. Pendiente verificar en HAOS físico.
- Pruebas en Cloud superadas con HA simulado, redirecciones restringidas y fallo total por tiempo de espera.

# Inversiones · 0.11.0-beta.7

- Actual por defecto en la cartera privada. Consulta manual de precios por ISIN a Finect, separada del histórico. Usa las rutas existentes y las tablas settings y revisions sin migración. La demo conserva su comportamiento aislado.
- Revisión explícita por mes, saldos y versión del lote. Si falta un VL se ofrecen candidatos del mismo mes para revisar o se importa por CSV. La ficha pública no garantiza series históricas ni disponibilidad. Sin actualización automática.
- En Cloud pasan portabilidad, importacion, libro, mensual, importar_web y ha con datos ficticios. El proveedor se ha simulado. Pendiente la comprobación en HAOS físico.

# Inversiones · 0.11.0-beta.6

- Vista provisional calculada al leer, sin cambios de esquema, precios guardados ni opciones. Se admiten diferencias entre ramas emparejadas. Siguen bloqueando las ramas sin pareja. La TWR conserva sus requisitos originales.
- La apertura prioriza meses valorados. Solo el último mes, si está en curso, puede usar VL anteriores como estimación. La TIR se limita al ámbito local. El resumen distingue los saldos ausentes y la clasificación sugerida de cada fondo.
- Pruebas con datos ficticios en Cloud y Supervisor simulado. Pendiente de comprobación en HAOS físico.

# Inversiones · 0.11.0-beta.5

- Traspasos con importes distintos. El aviso detalla fechas, netos y diferencia (entrada menos salida). Con precios completos se muestra el valor provisional en la revisión, el resumen y las inversiones. Los cierres y resultados de cartera siguen pendientes hasta justificar la diferencia. Los avisos ya guardados se detallan al recalcular el histórico. Pruebas ficticias de portabilidad, importación, libro e importar_web superadas.
- El importador agrupa los avisos por motivo y separa los errores que impiden guardar de las valoraciones de cierre pendientes. Sin cambios en los cálculos. Pasan portabilidad, ha, mensual e importar_web con datos ficticios.
- Icono y logotipo de tres barras para Home Assistant. Sin cambios en SQLite ni en las opciones. Los precios se siguen importando por CSV. Pendiente de comprobación en HAOS físico.

# Inversiones · 0.11.0-beta.4

- HAOS abre siempre la cartera privada y conserva usuario_id. La primera transición desde una base de pruebas comprueba los identificadores XX y respalda la base antes de retirar lotes y saldos en una transacción. Las carteras privadas existentes conservan los datos. El ejemplo temporal no cambia.
- El selector principal acepta archivos históricos y mensuales. Se mantienen vista previa, revisión de avisos y confirmación. Sin cambios en el motor financiero.
- Cloud con datos ficticios. Pasan portabilidad, ha, mensual e importar_web, incluido fallo simulado de respaldo. Docker amd64 desde beta 3 conserva el histórico privado sintético tras dos arranques y recupera las pruebas desde el respaldo. Imagen arm64 construida. Pendiente comprobar actualización y restauración en HAOS. El usuario confirmó la restricción de acceso en beta 3.

# Inversiones · 0.11.0-beta.3

- El usuario confirma en HAOS la actualización a beta 2, la conservación de los saldos y el regreso desde la demo. Beta 3 muestra la versión de config.yaml, admite ISIN verificados por dígito de control bajo Ingress y bloquea la mezcla con lotes y saldos de prueba activos. Tras confirmar el primer lote privado se requiere datos_personales. La web independiente sigue restringida a pruebas.
- Cloud, exclusivamente datos sintéticos. Portabilidad, datos, importación, mensual, libro, importar_web y ha. Se comprobó el rechazo de ISIN inválidos, la clasificación, el modo demo y la restauración de SQLite en otra carpeta. Imágenes amd64 y arm64 construidas. En Docker amd64 se conservan cuatro movimientos y 1.970 € al pasar de beta 2 a beta 3 y en otro volumen con copia en reposo.
- Pendiente validar en HAOS la recuperación con Supervisor en una instancia aislada y los permisos con otro usuario. Mantener el modo de prueba hasta entonces. No se han leído extractos privados ni verificado su compatibilidad individual. Ver inversiones/DOCS.md.

# Inversiones · 0.11.0-beta.2

- Beta 1 instalada en HAOS según el usuario. Marzo ficticio conservado tras dos reinicios de HA. Dos cuentas guardadas después.
- Beta 2 añade acceso directo a Importar CSV y presentación temporal en cabecera. Recupera el histórico al confirmar la salida. Sin cambios en gráficos, esquema ni cálculo.
- Cloud. Pasan portabilidad, mensual, libro y ha. Chromium solo solicita el ejemplo durante la demo. Imágenes amd64 y arm64 construidas. En amd64, sobre el mismo volumen de Docker, la beta 1 y dos ejecuciones de la beta 2 conservan cuatro movimientos, 470 € invertidos y 1.500 € en cuentas.
- Pendiente comprobar actualización y restauración en HAOS con datos ficticios antes de valorar datos reales.

# Inversiones · 0.11.0-beta.1

- Aplicación HAOS en `inversiones/` con arranque Docker, Ingress para un usuario y SQLite en `/data/inversiones.sqlite3`. Las rutas anteriores enlazan al mismo código. Ver [guía](inversiones/DOCS.md).
- Cloud con datos ficticios. Pasan portabilidad, datos, libro y ha. Dos prefijos simulados en Chromium, acceso, migración simulada 4 a 5, reinicios y recuperación en otra carpeta. YAML leído y contenido Docker comprobado.
- Docker en Cloud (amd64, Python 3.13 Alpine). Compilación y tres arranques aislados con el mismo volumen /data. Una importación ficticia conserva la revisión y el capital tras dos sustituciones del contenedor. Acceso directo con identidad simulada denegado en cada arranque (403).
- Imagen arm64 construida en Cloud. Pendientes el arranque en aarch64, la distribución autorizada y el ensayo completo en HAOS desechable con Supervisor, actualización y restauración. Sin datos reales.

# Inversiones · 0.10 en desarrollo

## CSV mensual unificado · 0.10

- Instrucciones comunes para Dot y el hilo de finanzas. La cabecera de 17 columnas acepta los movimientos anteriores, precios de ejecución de los justificantes y filas VL independientes para el cierre mensual. Se admiten meses con solo precios.
- Las filas METAL, ETF, ACCION, INDICE y FX se validan y conservan en el mismo lote. Se consultan en Otros cierres guardados. Sus cálculos e integración con el panel siguen pendientes. Sin conexión al correo ni proveedores.
- Ejemplo actualizado en la misma ruta. Pruebas Cloud de importación, duplicados, corrección de VL, compatibilidad anterior, reversión, restauración y navegador correctas. Sin cambios en la instalación.

## TWR de cartera · 0.10

- Rentabilidad e Informes muestran la TWR acumulada de las inversiones. Se enlazan los tramos entre flujos externos al final del día. Se exige un VL independiente por cada fondo abierto en las fechas de flujo y un cierre común. Se muestra la primera carencia cuando falta información. La comparativa y el calendario conservan la rentabilidad simple enlazada.
- Ensayo temporal de 36 meses con 108 compras y 216 precios ficticios. TWR acumulada del 19,37 %. Comprobados aportaciones, venta total, transferencias, precios ausentes, restauración y navegador en Cloud. Sin cambios en la instalación ni en el esquema.
- Evaluación preliminar de precios. La CNMV publica datos mensuales de fondos. El plan gratuito de EODHD requiere clave y limita el histórico a un año. Cobertura por clase pendiente de validar. Sin integración externa.

## TIR con cobros · 0.10

- Ya implementada y probada la TIR con ventas parciales y totales, dividendos netos, comisiones y agrupación por día. Se excluyen traspasos internos, operaciones futuras e historiales externos incompletos. Se añaden los activos restantes al final. No se anualiza antes de 365 días entre flujos netos.
- El panel indica cuándo falta valoración, no hay solución o hay varias. Límite conservador de 24 cambios de signo. Pruebas libro.py e indicadores.py en Chromium y portabilidad.py correctas. Sin cambios de instalación.
- Pendientes precios externos y validación de fuentes antes de integrar un proveedor. No se han probado equipos físicos.

## Panel conectado · 0.9

- Las importaciones confirmadas alimentan todas las pestañas. El patrimonio requiere saldos del mes y fondos valorados. Clasificación por ISIN y cuentas por mes en SQLite 5. La vista ?ejemplo=3#resumen usa 36 meses ficticios aislados en memoria. Comprobadas actualización desde esquema 4 simulado, restauración en otra carpeta y reversión. Git local 6bd797d.

## Archivo mensual de Dot · 0.8

- El propietario pedirá a Dot un solo archivo al mes y lo importará a mano. Sin lectura del correo, tareas programadas, carpetas de entrada ni conexión con Dot. Se aplaza la automatización. La demo conserva exclusivamente identificadores y datos inventados.
- Movimientos → Importar CSV permite elegir o arrastrar un archivo de fondos del mes. La revisión se abre automáticamente y muestra operaciones, compras, duplicados y avisos. Solo se guarda al confirmar. Los precios de cierre se pueden aportar más adelante. Los movimientos del mes aparecen en el detalle del histórico. El resto del panel continúa separado.
- Las instrucciones descargables y MyInvestor-2024-03.csv usan el mismo contrato de 17 columnas. El histórico multimes, los precios, la fotografía fiscal y el pegado se conservan en Opciones avanzadas. La aplicación sigue en el esquema SQLite 4 de la versión 0.7.
- Pruebas Cloud en Chromium a 390, 768 y 1440 px, selección y arrastre del archivo, cancelación, mes erróneo, duplicados, referencias en conflicto e incorporación de una operación nueva. Se comprueba la restauración en otra carpeta y la migración simulada desde el esquema 3 con datos. Sin instalación física, conexión al correo ni publicación en GitHub.

## Fondos e importación ficticia · 0.7

- Movimientos → Importar CSV incorpora una prueba aislada en la misma aplicación. El ejemplo se carga bajo demanda. Los indicadores y gráficos originales conservan las series de demostración hasta conectar el motor al panel. Una sola cartera en la interfaz.
- Motor decimal en EUR con fecha de ejecución, posiciones, aportaciones y retiradas netas, traspasos internos y en tránsito, precios manuales o CSV, cierre mensual y resultado acumulado del ámbito local. Los precios ausentes y traspasos pendientes generan borradores. La fotografía de lotes fiscales queda separada.
- Vista previa sin escritura, duplicados, control de referencias, revisión de discrepancias y confirmación transaccional vinculada a la revisión. SQLite 4 guarda los lotes con las líneas originales, versiones de los cierres y reversiones en orden inverso. La migración desde 0.6 conserva los ajustes y crea una copia antes de modificar el esquema.
- Pruebas Cloud con los CSV ficticios de ejemplo. Enero 1.080 €, febrero 1.238 €, beneficio de febrero 48 €, acumulado 128 €. La corrección del VL a 58 € incrementa el cierre y el beneficio en 6 € y conserva el original. Probados la migración desde el esquema 3 simulado con lotes cargados, dos reinicios, la reversión, los conflictos y la restauración con comparación de informe y detalle en Chromium sin reimportación. El ensayo independiente de portabilidad sigue disponible.
- Límites de esta entrega en README. La fecha valor se almacena para una futura conciliación de efectivo. No hay cálculo completo de rentabilidad anualizada de las importaciones, coste heredado, integración bancaria, sincronización de precios ni autenticación para datos privados. El historial de lotes usa instantáneas completas y se ha probado a escala de demostración.
- Próximo paso previsto de desarrollo. Conectar los cierres al Resumen y a Rentabilidad con separación explícita de las series simuladas y validación de la cobertura. Quedan pendientes otras clases de activo, Ingress, el paquete instalable y las pruebas en Home Assistant OS y equipos físicos. Esta iteración queda en Cloud sin publicación en GitHub.

## Panel compacto y organización por tareas · 0.6

- Una cartera y siete pestañas. El Resumen presenta patrimonio y rendimiento, dos gráficos, riesgo, cobertura y aportaciones. Los indicadores llevan a su vista de detalle. El umbral inicial del aviso sobre reparto es de cinco puntos porcentuales por clase.
- Rentabilidad agrupa evolución, comparación con segunda inversión opcional, riesgo y calendario mensual en euros o porcentaje. El resultado anual encadena los rendimientos o suma los beneficios en euros, hasta el mes seleccionado.
- Los costes están en Inversiones. Patrimonio conserva distribución y cuentas. Planificación incluye los objetivos y el seguimiento. Informes permite exportar Markdown y descargar valoraciones en CSV.
- Pruebas superadas en Cloud con las siete comprobaciones de README.md. Se verificó que el resumen de ejemplo cabe sin desplazamiento vertical en Chromium a 1280 × 720, 1366 × 768, 1440 × 900 y 1920 × 1080. No se ha probado en Safari ni en equipos físicos.
- El propietario ha autorizado subir el código a la rama principal del repositorio público. Se excluyen bases, copias, configuraciones privadas y cambios introducidos durante la demostración. La distribución instalable para Home Assistant OS sigue pendiente.

## Resumen, indicadores y persistencia · 0.5

- Una sola cartera con todas sus posiciones y movimientos. Resumen comparte el total, saldo, inversión, evolución y desglose de Patrimonio. Ambas secciones conservan acceso a Reparto, Riesgo, Cuentas y Objetivos. Propiedades y otros bienes se aplazan.
- Nueve indicadores aprobados. Se destacan TIR personal, rendimiento a doce meses y diferencia con el índice. También se incluyen caídas, volatilidad provisional, coste estimado, concentración, cobertura, desviación del reparto y cumplimiento del plan. Los supuestos y cifras de demostración son ficticios.
- Servidor Python de demostración. SQLite externo y versionado para saldos y objetivos, con revisiones, comprobación de conflictos, copia y restauración. Los cierres de inversión, los índices y las operaciones siguen simulados. No se trasladan automáticamente datos de la pestaña temporal de 0.4.
- En Cloud pasaron datos.py y portabilidad.py, y las pruebas de navegador concepto.py, comparar.py, indicadores.py y patrimonio.py en Chromium a 390, 768 y 1440 px. No se ha comprobado Safari ni hardware físico.
- Remoto origin configurado para GitHub. Sin publicación ni autorización para datos privados. No se ha instalado en HAOS.
- Siguiente etapa prevista: completar el motor de cartera e importación con validación y conciliación. Después se evaluarán el acceso de Ingress y el empaquetado.
- Las notas de las versiones anteriores describen el estado histórico de cada entrega.

## Patrimonio · 0.4

- General, Reparto, Riesgo y Cuentas con enlaces directos. En Reparto se clasifica cada posición de prueba una sola vez. Se asume que Brisa es renta fija y el resto renta variable. Las cuentas forman el ahorro líquido.
- Riesgo muestra una escala propia de 1 a 5 según la pérdida estimada en un escenario hipotético de −25 % en renta variable, −5 % en renta fija y 0 % en cuentas. Se comparan la inversión y el total con cuentas. No hay calificación oficial ni datos reales.
- Saldos ficticios editables en céntimos para un mes concreto en la pestaña actual. Se usa sessionStorage solo para la simulación de saldos, con alternativa en memoria. No hay movimientos bancarios ni persistencia SQLite en la web. La futura instalación requiere identificadores estables y distinguir una cuenta sin dato de una cuenta a cero.
- En Cloud se verificaron portabilidad.py y las pruebas de navegador concepto.py, comparar.py y patrimonio.py en Chromium a 390, 768 y 1440 px. No se ha instalado en HAOS.
- KPI_Y_HOME_ASSISTANT.md recoge propuestas de indicadores y el plan de implementación. Pendientes la selección de indicadores y el alcance del piloto. GitHub sigue sin conectar.

## Comparar · 0.3

- Desde Comparar o la ficha de una posición se puede elegir una de las seis inversiones y uno de siete índices simulados, con la cartera invertida como segunda serie. Las series del índice son ficticias incluso cuando aparece el nombre de un índice conocido.
- La gráfica de rentabilidad bruta acumulada admite porcentaje y base 100, con inspección mensual y leyenda interactiva. Las barras muestran la tasa anualizada compuesta desde 12 meses. El cuadro compara las rentabilidades brutas en puntos porcentuales.
- El prototipo supone costes e impuestos nulos. Estima los rendimientos mensuales mediante Dietz modificado con aportación al final del día 5 y los enlaza geométricamente. No es una TWR exacta ni una TIR personal. La vista principal conserva la rentabilidad simple sobre capital aportado.
- Pasaron pruebas/portabilidad.py, pruebas/concepto.py y pruebas/comparar.py en Cloud. Las pruebas web cubren Chromium a 390, 768 y 1440 px. No se conectaron fuentes de precios, GitHub ni Home Assistant.

## Diseño revisado con el propietario

- Panel compacto con cifras, gráficos y tabla ordenable. En móvil la tabla precede a los gráficos secundarios.
- Por petición del propietario, el diseño adelanta categorías de las fases posteriores de REQUISITOS.md. En Inversiones aparecen al mismo nivel fondos, cartera Metal de MyInvestor como posición agregada, ETF y acciones individuales. Todas las cifras y operaciones son ficticias.
- Patrimonio suma inversiones y saldos de cuentas en cada cierre. El líquido queda fuera del cálculo del rendimiento de las inversiones. Los porcentajes de Patrimonio usan el total patrimonial y los de Inversiones usan solo el valor invertido.
- La vista estática usa web/demo.js, independiente de los CSV. No hay persistencia, conexión bancaria, precios externos ni importación. Los datos se han creado para probar la presentación, no para reconstruir operaciones.
- En 0.2 se comprobaron las cinco vistas, los filtros, el detalle de Metal, el orden y las sumas de 13 cierres en Chromium de Cloud a 390, 768 y 1440 px. Pasó el ensayo SQLite independiente. Pendientes Safari y equipos físicos.
- Próximo paso previsto tras validar el diseño y acordar GitHub, desarrollar el modelo persistente y el flujo de fondos. GitHub sigue sin conectar.

## Acordado

- Desarrollo en Codex Cloud exclusivamente con ejemplos sintéticos. La primera entrega es la web de fondos para validar antes de instalar.
- Aplicación web portable y datos privados persistentes. Primer destino de uso en Home Assistant OS. Posibilidad de traslado posterior sin reimportación.
- Distribución prevista desde GitHub público, sin publicar nada hasta que el propietario lo autorice. El código y los archivos de ejemplo pueden viajar juntos. Las bases reales, copias, configuraciones privadas y extractos nunca se incorporan al proyecto.
- Revisar con el propietario cualquier cambio de alcance, coste, alojamiento, distribución o visibilidad antes de hacerlo.

## Verificado en un entorno temporal

El ensayo de referencia en Python y SQLite procesa dos veces cuatro operaciones ficticias sin duplicarlas. Comprueba los dos cierres y conserva el vínculo del traspaso. Simula el fallo de una migración, comprueba la reversión, aplica una actualización y verifica dos reaperturas en otro directorio. Restaura por separado la copia de la versión antigua y comprueba que una ruta errónea no abre una base vacía.

## Pendiente

Implementar la web con el flujo completo de fondos descrito en REQUISITOS.md. La prueba de referencia no es el motor de producción. Probar de nuevo con la implementación, incluido el acceso de usuario. Quedan pendientes las pruebas de navegador del flujo completo, montaje en Home Assistant, actualización en el dispositivo y migración de la web. No existe aún versión instalable ni repositorio publicado desde esta entrega.
