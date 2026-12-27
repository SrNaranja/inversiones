# Indicadores aprobados y camino a Home Assistant OS

## Decisiones para el panel

Se han seleccionado los nueve indicadores. La demostración 0.6 los distribuye por secciones para una sola cartera. El Resumen prioriza la rentabilidad y el patrimonio total. La pestaña Planificación configura las metas del escenario y el índice simulado de referencia. La prioridad indica el orden de validación para la futura versión instalable.

| Prioridad | Indicador y ubicación | Cómo se calcula y para qué sirve |
|---|---|---|
| 1 | Meses de cobertura en Planificación | Líquido disponible para emergencias dividido entre gastos esenciales mensuales. Permitir excluir dinero comprometido. Requiere un único importe mensual de referencia y evita importar gastos bancarios. |
| 1 | Desviación del reparto objetivo en Planificación | Peso actual menos objetivo, en puntos porcentuales, y equivalente en euros sobre el mismo total. Permite distinguir una desviación del mercado de una decisión de ahorro. Los tres objetivos los define el usuario y deben sumar 100 %. |
| 1 | Caída desde máximos en Riesgo | Serie de retorno total dividida por su máximo previo menos uno. Mostrar caída actual, peor caída mensual acumulada y meses hasta recuperar el máximo. Usar cierres mensuales y excluir el efecto de aportar o retirar dinero. |
| 1 | TIR personal en Rentabilidad | Tasa anual que iguala el valor actual de los flujos fechados y el cierre. Base de 365 días. Indica el resultado personal atendiendo a cuándo se invirtió. Excluir traspasos internos de la cartera. Mostrarla desde un año, con historia completa y solución única. |
| 2 | Cumplimiento del plan mensual | Aportaciones externas efectivas frente a las previstas en el mes y en el año. Mostrar euros pendientes y porcentaje solo con objetivo positivo. Nunca generar compras a partir del plan. |
| 2 | Rentabilidad relativa a 12 meses | Diferencia en puntos porcentuales entre la rentabilidad de las inversiones y la referencia seleccionada. Comparar misma divisa, fechas y tratamiento de dividendos. El índice debe ser apropiado para el reparto de activos. |
| 2 | Concentración | Peso de la mayor posición y de las tres mayores sobre inversiones. Sin desglose de fondos o de Metal mide concentración por producto, no exposición real a empresas concretas. |
| 3 | Volatilidad anualizada | Desviación típica muestral de retornos mensuales multiplicada por la raíz de 12. Ventana de 36 meses. Con entre 12 y 24 meses disponibles en la demo se muestra una estimación provisional. |
| 3 | Coste anual estimado | Sumar el coste corriente de cada producto ponderado por su valor. Informar cobertura y evitar descontar otra vez costes ya reflejados en el precio. |

### Ejemplo exclusivamente ficticio

En diciembre de 2025 la demo arranca con 11.250 € líquidos. Si todo fuera disponible y los gastos esenciales fueran 1.500 € mensuales, habría 7,5 meses de cobertura. Estos valores iniciales pueden modificarse en la demo.

Con un objetivo de prueba del 65 % en renta variable, los 41.742,40 € sobre 59.890 € representarían un 69,70 %, o 4,70 puntos porcentuales por encima. El objetivo inicial es ficticio y editable.

### Qué mostrar si faltan datos

Mantener siempre a la vista la fecha del último cierre, el número de posiciones con precio válido, la antigüedad de las valoraciones y las cuentas sin confirmar. Un dato desconocido no equivale a cero. Si falta un precio o una clasificación, marcar el total parcial y omitir la puntuación que dependa de él. Si falta el valor justo antes de una aportación, identificar como estimación cualquier rentabilidad enlazada que lo necesite.

## Pasos para una primera versión en Home Assistant OS

| Fase | Trabajo | Prueba para darla por terminada |
|---|---|---|
| 1. Alcance y código | Indicadores seleccionados. El propietario autorizó la publicación del código de demostración en GitHub. Acordar el alcance del piloto. Revisar código, historial y exclusiones antes de proponer una URL de distribución. | Solo código, documentación y ejemplos inventados. Repositorio y publicación aprobados por separado. |
| 2. Datos duraderos | Mantener una sola aplicación web. Backend Python y SQLite con esquema versionado, ruta externa configurable en Cloud y `/data/inversiones.sqlite3` en HAOS. Guardar identificadores, precios, movimientos, saldos por cuenta y fecha, objetivos, preferencias y cierres. | Primera instalación vacía. Tras dos reinicios se conservan los saldos e identificadores. Si falta una base previamente esperada, se bloquean escrituras. |
| 3. Flujo financiero | Empezar por fondos y cuentas. Importación CSV o pegado con revisión y deduplicación, control de traspasos, cierres y correcciones. Para mantener la vista completa, acordar cómo cargar Metal agregada, ETF y acciones. Separar clasificación de activo de tipo de producto y admitir mixtos. | Con los CSV de control, importar dos veces deja 4 operaciones. Enero termina en 1.080 € y febrero en 1.238 €. La corrección del precio de Verde añade 6 €. Las cuentas no inflan la rentabilidad y Metal no se duplica. |
| 4. Acceso privado y paquete | Preparar `repository.yaml`, directorio de aplicación, `config.yaml`, imagen de construcción y notas de versión. Configurar Ingress y entrada en barra lateral. Solo aceptar al usuario autorizado a través del proxy de confianza. Mantener los datos fuera de Git y del directorio web. | Navegación con prefijo variable. Probar identidad ausente, errónea y válida en web, API, descargas y escrituras. Sin puerto directo para el usuario, telemetría ni recursos de terceros. |
| 5. Recuperación | Crear copia consistente con la API de SQLite antes de migrar. Probar integridad y permisos, migración transaccional, fallo controlado y restauración en otro directorio. | Comparar cierres, saldos, configuraciones y permisos tras actualizar y reiniciar dos veces. Recuperar la versión anterior compatible sin reimportar. |
| 6. Piloto en HAOS | Con autorización, probar en una instalación desechable y confirmar URL, rama estable e identificador. Instalar desde el repositorio aprobado en la tienda de aplicaciones de HAOS. Cargar solo datos ficticios. | Ejecutar una actualización con el botón Actualizar y restaurar una copia en HAOS. Validar en los navegadores previstos. Solo después plantear la instalación definitiva. |

El ensayo SQLite incluido es independiente de la web. Las pruebas en Chromium de Cloud no certifican el funcionamiento en HAOS.

### Documentación oficial de referencia

- [Persistencia, actualizaciones y copias](https://contributors.home-assistant.io/apps/how-apps-work/)
- [Repositorio de aplicaciones](https://contributors.home-assistant.io/apps/guides/repository/)
- [Versiones y distribución](https://contributors.home-assistant.io/apps/guides/publishing/)
- [Acceso por Ingress](https://contributors.home-assistant.io/apps/guides/ingress/)
