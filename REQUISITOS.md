# Inversiones · Encargo para Codex Cloud

**Empieza por la primera entrega.** Construye y prueba en este espacio una aplicación web privada en español para seguir fondos de inversión. Usa exclusivamente datos ficticios. El usuario importará el histórico real en su Home Assistant OS cuando haya validado la instalación. No solicites extractos reales, acceso a su equipo, credenciales ni datos de su cartera. Responde en español, con instrucciones breves.

## Regla principal para todas las versiones

Importar el histórico una vez. Cada cambio posterior debe conservar datos, configuración y acceso. Un usuario que pide cambiar un gráfico debe poder instalar la actualización y ver el mismo histórico sin repetir pasos de configuración.

- Mantén una única aplicación y un motor de cálculo. Separa el código desplegable del almacenamiento. En desarrollo usa un directorio de datos externo configurable y temporal para pruebas. En Home Assistant usa SQLite en `/data/inversiones.sqlite3`. Nunca guardes movimientos en el paquete, Git, archivos web, registros o localStorage como fuente única.
- Evita que una actualización vuelva a importar, restablezca opciones, cargue ejemplos o cree una cartera vacía por error. Distingue primera instalación, reinicio, recuperación y actualización. Si la base esperada no se puede abrir, detén las escrituras y explica cómo recuperar la copia.
- Guarda identificadores estables, importaciones, correcciones, cierres versionados, precios, lotes, asignaciones de columnas, preferencias y plan mensual. Una modificación de interfaz no exige migración. Un cambio de fórmula debe conservar los originales e identificar cualquier resultado recalculado y su versión.
- Versiona el esquema desde el primer día. Antes de migrar crea y valida una copia consistente de SQLite, incluidos datos pendientes del diario. Comprueba espacio, bloquea escrituras concurrentes y aplica migraciones ordenadas, transaccionales y reanudables. Comprueba integridad y relaciones antes de confirmar. Ante fallo, conserva el estado anterior, muestra instrucciones de recuperación y nunca inicialices en blanco. Rechaza escrituras con una versión de código incompatible. Documenta cómo restaurar aplicación y datos compatibles juntos.
- Prueba cada entrega actualizando desde una versión anterior con datos sintéticos ya cargados. Comprueba identificadores, cantidades, precios, cierres, correcciones y permisos tras reiniciar dos veces. Simula una migración fallida y una restauración. En la primera entrega usa un esquema anterior de prueba y etiqueta la simulación. No afirmes que se ha probado en HAOS si solo se ha simulado.
- El objetivo de distribución es instalar una vez y pulsar «Actualizar» en Home Assistant para cada versión aprobada. El origen previsto es un repositorio público de GitHub que contenga solo código, documentación genérica y ejemplos ficticios. El propietario aprobará la publicación y la URL antes de instalar. Probar primero en un entorno desechable y no cambiar de identidad tras la primera carga real. Conservar su URL, rama e identificador de aplicación (slug). Preparar versiones crecientes en config.yaml, notas de cambios, copia coherente y aviso de incompatibilidades. No depender de editar YAML, reemplazar paneles o reinstalar en cada actualización. Avisar de posibles reinicios breves.
- No crear ni publicar repositorios remotos, activar servicios, elegir visibilidad del código, desplegar en casa ni activar actualizaciones desatendidas sin autorización. Si falta un canal de distribución, dejarlo identificado como pendiente. No construir un actualizador propio.

## Una misma web dentro y fuera de Home Assistant

La web tiene que poder ejecutarse en un servidor independiente. Home Assistant es el primer destino de instalación. El dominio, los cálculos, las rutas de la API, las importaciones y la interfaz no deben depender del Supervisor ni de entidades, automatizaciones o plantillas de HA. No hacen falta dos aplicaciones.

- Aislar el acceso a datos detrás de una ruta configurable. La aplicación conserva los identificadores y las relaciones en una sola base SQLite portable. Guardar también en ella los ajustes funcionales. No guardar claves, cookies, credenciales ni rutas absolutas entre los ajustes que se exportan.
- Separar la identificación de usuario del resto de la lógica. En HAOS usar el adaptador de Ingress. En desarrollo independiente permitir solo una demostración sintética sobre bucle local. La futura instalación independiente con datos reales debe exigir autenticación propia, ignorar las cabeceras de HA y bloquearse si falta configuración. No ofrecer acceso a Internet ni configurar alojamiento externo sin autorización posterior.
- Comprobar enlaces, gráficos, ficheros, descargas y API tanto desde la raíz como bajo un prefijo de Ingress variable. Evitar rutas absolutas y enlaces a direcciones locales fijas.
- Incluir una función de copia y verificación independiente del formato de exportación mensual. Crear la copia con la API de respaldo de SQLite, nunca copiando solo el archivo principal de una base abierta. Mantener el respaldo fuera de las rutas web. Documentar el traslado privado de la copia a un directorio vacío, comprobación de versión, integridad, registros, cierres y permisos, y vuelta atrás conservando el origen. Durante un traslado definitivo detener las escrituras y dejar un único destino activo.
- Criterio de aceptación de la aplicación. Generar movimientos y cierres con el motor real de la app, actualizar el esquema, recuperar la copia en otro directorio, arrancar el mismo servidor sin Home Assistant en modo de prueba y comparar vistas, saldos e informes. Hacerlo sin cargar CSV por segunda vez. El ensayo incluido en pruebas es un control de referencia independiente, que no sustituye a la prueba de la aplicación.
- Repositorio de versiones. Incluir repository.yaml, el directorio de la aplicación, config.yaml, instrucciones de instalación, cambios y archivos de construcción en la fase de empaquetado. Mantener una única rama estable para instalaciones. Las pruebas o solicitudes de cambios no se deben convertir en versiones que se ofrezcan a los usuarios antes de su aprobación. Evitar publicar secretos, identificadores privados, registros o datos reales incluso en el historial y en capturas. No pedir servicios de pago.

## Orden de trabajo

1. **Primera entrega en Cloud.** Web ejecutable con datos sintéticos, persistencia, importación de fondos, conciliación, informes, gráficos y pruebas de actualización. Entregar una versión demostrable que funcione, con instrucciones de arranque y pruebas. Priorizar Chrome de escritorio y Safari para Mac, con diseño adaptable al iPad y al iPhone. No construir aplicaciones separadas.
2. **Validación y empaquetado.** Tras revisar la primera versión, preparar la aplicación de Home Assistant OS con Ingress, verificar permisos, copias, actualización y recuperación. Antes de importar nada real, ensayar una actualización completa en HAOS con registros ficticios y confirmar el origen estable. Una instalación real arranca vacía. Mostrar una vista previa de la carga inicial, aceptar tras confirmación y permitir exportar o restaurar localmente.
3. **Ampliaciones bajo petición.** Cotizados, cartera automatizada, ahorro sencillo, automatización mensual y, finalmente, patrimonio. Reservar tipos e identificadores compatibles desde el principio. No implementar estas ampliaciones en la primera entrega.

Trabaja en cambios pequeños. Conserva en el proyecto el código fuente, las pruebas, esta especificación y un ESTADO.md breve con versión, decisiones aprobadas, pruebas, límites y próximo paso. En entregas posteriores parte de la versión existente. Si el entorno no tiene almacenamiento duradero del código, entrega una copia descargable sin datos y avisa antes de dar por segura la continuidad entre tareas. No abras servicios ni instales nada en los equipos del usuario.

## Límites

Coste adicional cero. Sin suscripciones, pruebas comerciales, altas obligatorias, claves de pago, servicios de IA en ejecución, CDN o telemetría. Ante cualquier requisito de pago o alta nueva, avisar antes de activar la integración. Tras la instalación, la aplicación debe poder trabajar sin Internet. Ninguna orden bancaria, análisis automático del correo o envío de información financiera.

Propuesta técnica ligera y sustituible por una equivalente justificada. HTML, CSS y JavaScript, backend Python, SQLite y recursos locales. En la instalación de Home Assistant, acceso por la barra lateral mediante Ingress. Comprobar la identidad del único usuario autorizado en el servidor en todas las rutas, ficheros, API, descargas y escrituras. Aceptar identidad solo desde el proxy de confianza. Denegar si falta, difiere o aún no se ha configurado. No exponer puertos directos, datos en /config/www ni sensores financieros. Desactivar cachés sensibles y proteger escrituras frente a peticiones cruzadas. Verificar los destinos de las copias antes de usar importes reales. Mantener el modo de prueba separado del modo HAOS.

## Experiencia y estadísticas

Recorrido mensual. Abrir mes, cargar o pegar movimientos, revisar excepciones, completar precios, cerrar y copiar el informe. Recordar ámbito y mes. Formato es-ES, EUR y Europe/Madrid. Navegación con teclado y táctil, sin depender solo del color. Revisar 390, 768 y 1440 px.

- **Resumen.** Valor, entradas, retiradas, beneficio neto, porcentaje simple, TIR personal anualizada, mes, año en curso, reparto y contribuciones. Mostrar fecha y cobertura. Curvas de valor frente a capital aportado y barras de beneficio por mes.
- **Fondos.** Tabla ordenable por nombre, ISIN, categoría, participaciones, precio y fecha, valoración, peso, coste vivo, ganancia, rentabilidad y cobertura. Incluir cerrados a petición. Permitir un plan mensual editable sin crear compras a partir del plan.
- **Ficha.** Distinguir mi inversión y el rendimiento del producto. Separar resultado realizado, latente y total, costes, distribuciones y operaciones. Evolución histórica, retornos mensuales y anuales, caída máxima y recuperación. Explicar cada cifra mediante sus datos y fórmula.
- **Comparar.** Seleccionar uno, varios, todos o una categoría. Elegir rango, mes, año, últimos doce meses, tres o cinco años y desde inicio. Retorno total en base 100 desde una fecha común, con leyenda interactiva y consulta por fecha. Mostrar «Sin periodo común» cuando proceda. Separar TIR personal, rendimiento del producto y ganancias en euros.
- **Cierres.** Versionar los cortes. Las correcciones invalidan y recalculan solo los periodos afectados, conservando el rastro anterior. Los cortes incompletos quedan en borrador. Separar ahorro de rendimiento.
- **Informe mensual.** Botón «Copiar resumen para ChatGPT», alternativa seleccionable y exportación Markdown y CSV. Incluir mes, versión, divisa, cobertura, apertura, entradas, salidas, resultado, cierre, aportaciones frente al plan, variación respecto al mes anterior, desglose por fondo e incidencias. Permitir omitir importes. Sin referencias privadas, rutas ni envío automático.

## Formato inicial y prueba de importación

UTF-8, punto y coma, fechas ISO y punto decimal. Importar tanto histórico multimes como archivos mensuales con las mismas 17 columnas. Aceptar también pegado. Ejemplo inventado con identificadores de prueba.

```csv
fecha_operacion;fecha_valor;cartera;referencia;tipo;isin;fondo;participaciones;precio;divisa;bruto;comisiones;gastos;impuestos;retenciones;neto;traspaso_id
2024-01-02;2024-01-03;Demo;D01;COMPRA;XX0000000010;Fondo Azul;10;100;EUR;1000;0;0;0;0;1000;
2024-02-05;2024-02-06;Demo;D02;TRASPASO_SALIDA;XX0000000010;Fondo Azul;2;110;EUR;220;0;0;0;0;220;INT-DEMO
2024-02-07;2024-02-08;Demo;D03;TRASPASO_ENTRADA;XX0000000028;Fondo Verde;4;55;EUR;220;0;0;0;0;220;INT-DEMO
2024-02-14;2024-02-15;Demo;D04;COMPRA;XX0000000028;Fondo Verde;2;55;EUR;110;0;0;0;0;110;
```

Precios de cierre ficticios. La fecha es la efectiva del valor liquidativo.

```csv
fecha_vl;isin;precio;divisa;tipo;fuente
2024-01-31;XX0000000010;108;EUR;VL;Demo
2024-02-29;XX0000000010;112;EUR;VL;Demo
2024-02-29;XX0000000028;57;EUR;VL;Demo
```

- Precisión decimal. Las unidades e importes se expresan positivos. El tipo fija el signo. Admitir COMPRA, VENTA, TRASPASO_ENTRADA, TRASPASO_SALIDA, DIVIDENDO y COMISION. Fecha de ejecución para posiciones, fecha valor para liquidación. Un campo vacío es desconocido. Distinguir cartera, intermediario, referencia y rama. Reimportar dos veces debe dejar cuatro ejecuciones. Dos compras con igual importe y referencias distintas siguen siendo independientes.
- Mostrar nuevas, duplicadas, dudosas, errores y variación de saldos antes de confirmar la transacción. Conservar identificador de lote y línea original. Corrección y reversión con dependencias. Comparar precio por unidades con bruto y neto con costes documentados, tolerancia de un céntimo. Una discrepancia requiere revisión sin modificar las participaciones de origen. Admitir coma decimal y fechas españolas mediante conversión explícita. Evitar ejecución de fórmulas en exportaciones.
- Emparejar traspasos por identificador aunque las fechas difieran. Registrar el tránsito una vez. Diferencias de importes sin justificar quedan pendientes. Dos entradas externas de otra entidad pueden corresponder a inversiones antiguas. Separar valor de entrada local y coste heredado. Para el historial completo no sumar el traspaso como aportación nueva. Si solo se conoce el coste agregado, no repartirlo arbitrariamente entre entradas ni afirmar una TIR completa.
- Las exportaciones de plusvalías activas son fotografías de lotes, nunca nuevas compras. Soportar el esquema «Fecha fiscal;Inversión;Valor de mercado;Resultado fiscal» con ISIN asociado, fecha española y coma decimal. Preservar varios fragmentos por fecha, controlar duplicados de exportación y evitar doble conteo con los movimientos. Sin fecha de valoración fiable, no usarlas como cierre oficial.
- Valorar con precios manuales o CSV. Ofrecer filas para los precios faltantes y guardar fuente, divisa y fecha. No presentar compras como cotización actual. No inventar precios futuros, ceros ni líneas entre datos desconocidos. Mostrar última fecha, antigüedad y total parcial. Una futura consulta pública sin registro debe ser opcional, autorizada y prescindible.

## Cálculos y pruebas de aceptación

- Valor en euros = participaciones × precio × euros por unidad de divisa. Priorizar efectivo en euros documentado. Evitar doble conversión, comisiones duplicadas o sumar dos veces distribuciones. Indicar impuestos pendientes y datos incompletos.
- Resultado neto = cierre − apertura − entradas externas + salidas externas, con flujos netos y ámbito explícito. Para la cartera, un traspaso interno implica flujo externo cero. En cada fondo se refleja su entrada o salida. Porcentaje simple = resultado dividido entre apertura más entradas externas. Si falta el denominador, indicar el motivo.
- TIR personal anualizada mediante flujos fechados, base 365, desembolsos negativos y retiradas y valor final positivos. Sin anualización por defecto para periodos menores de un año. Señalar historiales incompletos, raíces múltiples o ausencia de solución. No promediar TIR.
- Rendimiento del producto mediante valor liquidativo ajustado por distribuciones. Para la cartera, enlazar geométricamente los rendimientos entre flujos externos con valoraciones suficientes. Si faltan, no presentar una TWR exacta. La caída máxima usa la serie de retorno total frente a máximos anteriores e indica frecuencia.
- Prueba con los CSV anteriores. Enero cierra en 1.080 €. Febrero termina con 8 unidades de Azul y 6 de Verde, por 1.238 €. Entrada externa de febrero de 110 €, beneficio mensual 48 € y acumulado 128 €. Corregir el cierre de Verde a 58 € debe aumentar el valor y el resultado en 6 € y mantener intactos los movimientos. Probar también el cierre original tras actualizar la app.
- Pruebas independientes. Diez unidades compradas a 100 y valoradas a 110 tras 365 días sin otros flujos dan una TIR y TWR del 10 %. Dos fondos que suben el 5 % parten de 100 y llegan a 105. Simular ventas totales, reembolsos, comisiones, distribución, traspaso incompleto, varias carteras, precio ausente, cambio de año y filas repetidas. Generar al menos dos años ficticios para probar gráficos largos sin mezclar esos datos con las pruebas anteriores.

## Ampliaciones previstas

- Acciones, ETF, ETC y ETP con mercado, cantidad, precio, ticker, divisa, costes y efectivo neto en euros. Un título vinculado al oro o a un criptoactivo se valora por su propia cotización. Separar posiciones abiertas y cerradas.
- Roboadvisor agregado de renta variable. Conservar cambios de perfil, aportaciones y cierres publicados. No sumar simultáneamente el agregado y sus subyacentes. Distinguir efectivo transferido, invertido y rentabilidad publicada.
- Ahorro con nombre, saldo y tipo anual, sin movimientos bancarios. Historial de cambios e interés simple estimado por días, base 365. No sumar los intereses al saldo comunicado. Inmuebles y deuda atribuible en una fase posterior.
- Automatización opcional con Dot. Reutilizar el contrato mensual y la revisión de duplicados. Ningún acceso al correo, ninguna tarea ni conexión con el servidor doméstico durante el desarrollo.

## Referencias oficiales para el empaquetado

- [Persistencia, actualizaciones y copias](https://contributors.home-assistant.io/apps/how-apps-work/)
- [Repositorio de aplicaciones](https://contributors.home-assistant.io/apps/guides/repository/)
- [Versiones y distribución](https://contributors.home-assistant.io/apps/guides/publishing/)
- [Acceso por Ingress](https://contributors.home-assistant.io/apps/guides/ingress/)
