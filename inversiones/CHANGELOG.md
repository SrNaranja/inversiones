# 1.0.1

- Periodo compartido entre Resumen, Inversiones, Rentabilidad y Patrimonio, guardado en el navegador.
- Gráficas de capital invertido, valor de mercado y rentabilidad enlazada por grupo, tipo y selección de activos. Comparativa mensual en Resumen.
- Elección reversible de saldos manuales o importados por mes. Vista previa del resultado y patrimonio antes del cierre.
- Grupos vacíos ocultos en la distribución, nombres genéricos para carteras gestionadas y conservación de las etiquetas personalizadas.
- Conciliación reversible de diferencias entre traspasos internos desde Movimientos. Se mantienen los justificantes originales, las revisiones y los cierres vigentes.
- El aviso mensual se limita al mes de entrada. La TWR vuelve a calcularse al conciliar si hay precios suficientes.
- Actualización sin migración ni reimportación. Las revisiones anteriores requieren aceptación expresa.

# 1.0.0

- Datos e informes permite auditar y cerrar en conjunto los meses anteriores con confirmación explícita. Conserva las revisiones, respeta los saldos manuales y admite saldos importados.
- Los traspasos revisados dejan de generar avisos repetidos al importar. Las diferencias económicas se mantienen visibles en el histórico.
- Editar grupos se sitúa junto a Actualizar precios. La distribución parcial muestra porcentajes sobre importes conocidos y se sugiere renta variable para MSCI ACWI.
- Actualización sobre la instalación existente con copia de seguridad. Sin migración, dependencias ni rutas nuevas.

# 0.11.0-beta.20

- Importación de saldos históricos con vista previa y reversión. Se omiten estimaciones y saldos provisionales.
- Grupos editables en Inversiones y categorías con reparto porcentual en Patrimonio.
- Actualiza con copia de seguridad. Se conserva SQLite sin migración ni nuevas dependencias. Pendiente de prueba en HAOS físico.

# 0.11.0-beta.19

- Actualizar precios consulta fondos y cotizados en EUR de Xetra y Madrid. Se incorporan Yahoo Finance y Financial Times. Metal y cierres de cotizados siguen por CSV.
- Datos e informes separa inversiones y patrimonio, agrupa avisos de cuentas y explica los indicadores provisionales.
- Actualiza con copia de seguridad. No se cambia el esquema ni se requiere reimportar.

# 0.11.0-beta.18

- Datos e informes reúne Estado de los datos, Importar e Informes. Movimientos conserva el histórico y la revisión de traspasos.
- El diagnóstico muestra cobertura mensual, saldos, antigüedad y fuente de precios, incidencias con accesos directos e indicadores disponibles o pendientes.
- Actualiza con copia de seguridad. Se conservan los datos y la configuración sin reimportar.

# 0.11.0-beta.17

- Distribución permite activar o desactivar Ahorros líquidos independientemente de los tres grupos de inversiones.
- Riesgo incluye oro y criptoactivos, explica la escala y muestra el importe restante tras la caída simulada con y sin cuentas.
- Se conservan datos y configuración. Actualiza con copia de seguridad, sin reimportar.

# 0.11.0-beta.16

- Inversiones agrupa fondos, cartera Metal y acciones y ETF en bloques desplegables. Los ETC y ETP se incluyen en el último grupo. Cada bloque muestra valor de mercado, capital invertido, plusvalía latente y rentabilidad.
- Patrimonio → Distribución permite combinar los tres grupos. Se añaden Oro y Criptoactivos. Se mantienen los datos guardados y el CSV anterior.
- Actualiza con copia de seguridad. No hace falta reimportar.

# 0.11.0-beta.15

- Acciones, ETF, ETC, ETP y cartera Metal agregada. Importación por CSV ampliado con importes en euros o en divisa y cierres con cambio a euros. Finect sigue limitado a fondos.
- Filtros y selección de inversiones para consultar indicadores conjuntos. Las posiciones vendidas conservan su histórico.
- Saldos por CSV e interpolación identificada entre dos saldos reales de la misma cuenta. Las estimaciones no intervienen en la TIR.
- Actualiza con copia de seguridad. Se conserva el formato anterior, sin reimportar fondos. Consulta Instrucciones comunes para las nuevas columnas.

# 0.11.0-beta.14

- Resumen muestra la rentabilidad simple de las posiciones abiertas al final del periodo. Rentabilidad conserva la acumulada enlazada. La guía explica las dos cifras. Sin cambios en los datos ni en la instalación.

# 0.11.0-beta.13

- Resumen y Rentabilidad comparten periodo de análisis. El selector de valoración fija el límite y la foto patrimonial. 12M incluye el mes seleccionado. YTD empieza en enero. Los intervalos personalizados se eligen por meses.
- La ficha de cada fondo hereda el periodo y permite cambiarlo localmente. Usa el cierre previo como apertura, calcula el beneficio y compara las tasas del intervalo. Por debajo de 365 días se muestran tasas efectivas.
- Activa la copia de seguridad antes de actualizar. No necesitas reimportar movimientos.

# 0.11.0-beta.12

- TIR personal destacada, anualizada del fondo por precios y diferencia en puntos porcentuales. La ficha compara ambas tasas hasta el último VL o la salida. Se conserva la curva mensual enlazada.
- Se usa el precio de entrada si falta el VL inicial. La reinversión de dividendos registrados requiere importe bruto, unidades y VL en la fecha de operación. La guía recoge estas limitaciones.
- Activa la copia de seguridad antes de actualizar. No necesitas reimportar movimientos.

# 0.11.0-beta.11

- Inversiones muestra rentabilidad acumulada sobre coste abierto, anualizada aproximada y TIR personal por fondo sin depender del índice. Las tasas anuales requieren al menos 365 días.
- Pulsa el fondo para ver su gráfica de rentabilidades mensuales enlazadas y seleccionar 3M, 6M, 1A, 3A o Inicio. La guía explica los cálculos.
- Activa la copia de seguridad antes de actualizar. No necesitas reimportar movimientos.

# 0.11.0-beta.10

- Movimientos incorpora búsqueda, filtros, ordenación y precio por unidad. Pulsa el fondo para ver la referencia. Puedes marcar diferencias como revisadas y reabrirlas sin modificar la contabilidad.
- Inversiones conserva fechas e importes en una línea, distingue los resultados por color y muestra las participaciones completas en la ficha.
- Patrimonio separa cuentas e inversiones por valor y peso. Distingue la distribución completa de la valoración provisional y explica cuándo faltan saldos para la gráfica.
- Activa la copia de seguridad antes de actualizar. No necesitas reimportar movimientos.

# 0.11.0-beta.9

- Inversiones muestra el coste medio, el capital invertido y la plusvalía en euros y porcentaje de las posiciones abiertas. La ficha separa ventas, traspasos e histórico.
- Resumen conserva el resultado histórico y muestra el capital neto. Rentabilidad desglosa los resultados desde el inicio.
- Guía de indicadores desplegable con fórmulas y un ejemplo. El coste medio es económico, no fiscal.
- Los cálculos usan los movimientos guardados. Sin migración ni reimportación.

# 0.11.0-beta.8

- Se renumera la beta 7.1 para que Home Assistant detecte la actualización desde la beta 7.
- Se corrige la consulta de precios cuando Finect redirige a la ficha del fondo. Se muestran los motivos de fallo y un aviso rojo si falla toda la consulta. No hace falta reimportar movimientos.

# 0.11.0-beta.7

- Actual separa las últimas participaciones, los precios y los saldos conocidos de los meses históricos. La gráfica distingue el tramo provisional.
- Actualizar precios consulta Finect por ISIN bajo demanda. Si la consulta falla se mantiene el último precio conocido. Sin tareas programadas.
- Cerrar mes permite revisar movimientos, VL y saldos y conservar la fotografía confirmada. Los precios de otro mes no sirven para cerrar.
- Desde beta 6, actualiza con copia previa. Sin reinstalar, cambiar opciones ni repetir la importación.

# 0.11.0-beta.6

- Al abrir la cartera se selecciona el último mes con precios completos. El mes en curso puede mostrar una estimación con la fecha y la antigüedad del precio más antiguo.
- Con traspasos emparejados de distinto importe se muestran gráficas, beneficios y rentabilidades provisionales. La diferencia puede afectar al resultado. Los avisos y los cierres originales se conservan.
- La TIR en MyInvestor cuenta los traspasos externos por su valor de entrada o salida. Excluye la etapa anterior en otras entidades.
- Sin saldo de cuentas, el patrimonio provisional muestra solo inversiones. Revisa las sugerencias por nombre en Patrimonio → Distribución. Las selecciones manuales tienen prioridad.
- Desde beta 5, haz copia de seguridad y actualiza sin cambiar las opciones ni volver a importar.

# 0.11.0-beta.5

- La revisión de CSV agrupa los avisos y separa errores, advertencias y precios pendientes.
- Si los importes de un traspaso difieren, revisa las fechas, los importes y la diferencia en Movimientos. Con precios completos verás el valor provisional de las inversiones. La rentabilidad de la cartera queda pendiente de conciliación.
- Nuevo icono y logotipo para Home Assistant.
- Desde beta 4, haz una copia de seguridad y actualiza sin cambiar las opciones ni volver a importar datos. Los avisos anteriores se detallarán al recalcular el histórico.

# 0.11.0-beta.4

- Actualiza con copia previa. Se conserva el usuario y cualquier cartera privada existente. Los lotes y saldos de prueba anteriores se respaldan antes de dejar vacía la cartera. Sin configuración adicional.
- **Importar CSV → Elegir archivo** admite históricos de varios meses y archivos mensuales. Revisa los avisos antes de confirmar.
- La demo permanece separada. Consulta Documentación para recuperar la versión anterior desde la copia de Home Assistant.

# 0.11.0-beta.3

- Versión visible en la cabecera y en la demo. Gráfica de resumen sin cambios.
- Importación privada opcional en HAOS con validación de ISIN y revisión previa. Las pruebas permanecen activas por defecto. Sin cambios de esquema ni borrado de datos.
- Mantén inicializar y datos_personales desactivados al actualizar desde beta 2. Comprueba tu copia en una instancia aislada antes de pasar a la cartera privada. Consulta Documentación.

# 0.11.0-beta.2

- Acceso a Importar CSV en la cabecera y demo temporal de tres años con salida confirmada.
- Actualización desde beta 1 sin cambios en SQLite ni en las opciones. Haz una copia antes de actualizar. Conserva inicializar desactivado y comprueba el cierre tras el reinicio.

# 0.11.0-beta.1

Primera beta local para HAOS con Ingress para un usuario y almacenamiento persistente en /data. Conserva el motor y el esquema 5 de la 0.10. Requiere configurar el usuario y autorizar la primera inicialización. Solo para datos ficticios.
