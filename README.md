# Inversiones · 1.0.1 para Home Assistant OS

Aplicación para una cartera y sus cuentas. Consulta la [guía de actualización, copias y modo privado](inversiones/DOCS.md). La aplicación de HAOS abre tu cartera privada. Pulsa **Ver demo** para explorar tres años ficticios. La importación privada está limitada a Home Assistant con Ingress. Antes de usar datos personales, comprueba los permisos y restaura una copia de prueba en una instancia aislada.

La web independiente y las pruebas de este repositorio usan exclusivamente datos ficticios.

## Abrir en local

Desde la carpeta del proyecto, con Python 3.10 o posterior, crea una base nueva fuera del código una sola vez.

```sh
python servidor.py --datos ../demo-inversiones --crear
```

Para iniciar o volver a abrir la aplicación ejecuta el siguiente comando. Después abre [la demo local](http://127.0.0.1:3000/).

```sh
python servidor.py --datos ../demo-inversiones
```

El servidor escucha en el bucle local. La opción de demostración Cloud se reserva para la vista privada de desarrollo con información sintética. Usa la versión con servidor para conservar los cambios en SQLite. Si se sirve solo la carpeta web mediante un servidor estático, los cambios de esa modalidad son temporales y están separados de SQLite.

## Qué probar

- **Resumen** reúne el patrimonio, cuatro indicadores de rendimiento, dos gráficos y tres indicadores de seguimiento. Cada cifra abre su detalle. Se avisa si faltan aportaciones o cobertura, o si alguna clase se desvía al menos cinco puntos porcentuales del objetivo.
- **Inversiones** permite filtrar y ordenar posiciones, abrir sus fichas y consultar el coste anual simulado.
- **Rentabilidad** agrupa evolución, comparativa, riesgo y calendario. Se pueden comparar una o dos inversiones con la cartera y un índice simulado. El calendario alterna entre euros y porcentajes. Cada año termina en el último mes disponible, sin rellenar meses futuros.
- **Movimientos** presenta las operaciones simuladas del mes y ofrece la pestaña **Importar CSV** para ensayar el motor de fondos.
- **Patrimonio** mantiene las vistas General, Distribución y Cuentas. Permite editar saldos ficticios por mes. Las propiedades, otras deudas y bienes quedan para más adelante.
- **Planificación** permite ajustar reparto, gastos esenciales, reserva comprometida, cobertura, aportación y referencia simulada. Son metas globales para evaluar todos los meses. No crean operaciones.
- **Informes** permite copiar el cierre y descargar el informe en Markdown o el detalle de valoraciones en CSV.

## Importación mensual con Dot o el hilo de finanzas

Entrega las [instrucciones comunes](Instrucciones-Dot.txt) al asistente elegido. Usa las mismas referencias y los mismos identificadores si cambias de asistente. En [Movimientos · Importar CSV](http://127.0.0.1:3000/#importar) abre el [ejemplo unificado](ejemplos/MyInvestor-2024-03.csv) o pulsa **Probar con un ejemplo**. Revisa antes de confirmar. En un histórico vacío las cuatro operaciones y los dos VL dejan un cierre de 470 €. Las cinco valoraciones complementarias se guardan aparte y no computan en las cifras del panel.

El archivo mensual acepta operaciones, cierres o ambos. El precio de ejecución procede del justificante, el VL de la valoración mensual. La TWR puede quedar pendiente si faltan precios en días con flujos. No se consultan proveedores ni se accede al correo. En Cloud usa únicamente datos ficticios.

## Opciones avanzadas

Abre [Movimientos · Importar CSV](http://127.0.0.1:3000/#importar) en la versión con servidor. Despliega **Opciones avanzadas** y pulsa **Cargar ejemplo**, **Revisar lote** y **Confirmar lote**. El histórico de prueba se guarda en SQLite junto a los ajustes, y alimenta el panel al confirmar las operaciones. Usa solo datos inventados. El filtro de identificadores XX ayuda a evitar errores y no anonimiza el texto libre.

- El ejemplo contiene cuatro movimientos y tres precios. Enero cierra en 1.080 € y febrero en 1.238 €, con 48 € de resultado mensual y 128 € acumulados. Si repites los archivos se omiten los duplicados.
- En febrero pulsa **Editar VL** en Fondo Verde, cambia 57 por 58, revisa y confirma. El cierre sube a 1.244 €. El selector de versión permite consultar y descargar el cierre anterior. **Revertir lote** deshace el último lote activo y conserva las revisiones. Para corregir un movimiento revierte los lotes hasta el que lo contiene y vuelve a introducir los datos corregidos en orden.
- Puedes pegar o elegir los CSV por separado. Utiliza las cabeceras de [movimientos](ejemplos/movimientos.csv) y [precios](ejemplos/precios.csv), UTF-8 y punto y coma. Fechas ISO y punto decimal o conversión explícita de fecha española y coma decimal. Sin separador de miles, solo EUR y un único intermediario de prueba. Hasta 5.000 filas por archivo y 1 MiB por petición, con un máximo de 15.000 filas activas y 25.000 combinaciones de posición y mes. Esta versión guarda instantáneas completas por lote.
- El motor usa la fecha de ejecución y el último valor liquidativo del mes desde el último cambio de unidades. Muestra su antigüedad a fin de mes. Cuando falta un precio o un traspaso interno queda sin conciliar, muestra un borrador con el valor parcial. La rentabilidad simple divide el resultado entre la apertura más las entradas. Los pagos de comisiones aislados se tratan como dinero aportado para cubrir el gasto. Los dividendos y reembolsos netos son salidas al titular.
- Un traspaso interno conciliado no aporta capital a la cartera. Un identificador que empieza por `EXT-` delimita una entrada o salida del ámbito local, sin inferir el coste heredado. La fotografía fiscal opcional se asocia a un ISIN ficticio y se conserva por separado. Los fragmentos nunca crean compras o valoraciones. No se calcula una TIR completa ni se realizan consultas bancarias o de precios.

El panel utiliza los fondos importados si hay movimientos. Los índices de la comparativa siguen simulados. No introduzcas información real en la demo.

## Copia y restauración de la demostración

Ejecuta `python servidor.py --datos ../demo-inversiones --copia ../respaldo-demo.sqlite3` con un archivo de destino nuevo fuera del proyecto. Se usa la API de respaldo SQLite y se valida la copia. Para ensayar el traslado, detén la escritura, conserva el origen, coloca una copia en una carpeta nueva con el nombre `demo.sqlite3` y arranca con `--datos` apuntando a esa carpeta, sin `--crear`. Comprueba los permisos, saldos, ajustes, lotes y cierres antes de abandonar el origen. Al actualizar, la aplicación comprueba espacio y crea una copia junto a la base, por ejemplo `demo.v2.sqlite3` para el esquema de 0.6. Conserva esa copia y el código compatible. Para retroceder, detén el destino y vuelve a abrir el origen con su versión compatible.

## Verificación

Las pruebas de navegador crean servidores locales y bases efímeras separadas de la demo. En Cloud usan Playwright y Chromium en `/usr/bin/chromium`.

```sh
python pruebas/portabilidad.py
python pruebas/datos.py
python pruebas/importacion.py
python pruebas/importar_web.py
python pruebas/mensual.py
python pruebas/concepto.py
python pruebas/comparar.py
python pruebas/patrimonio.py
python pruebas/indicadores.py
python pruebas/panel.py
```

El ensayo de portabilidad usa los CSV sintéticos en un esquema de referencia. Las pruebas de importación usan el motor de la aplicación y comprueban también la migración desde un esquema intermedio simulado y la restauración de la base en otro directorio sin repetir la carga. Consulta [Estado](ESTADO.md), [Indicadores y plan de Home Assistant](KPI_Y_HOME_ASSISTANT.md) y [Requisitos](REQUISITOS.md).
