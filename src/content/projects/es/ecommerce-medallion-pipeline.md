---
title: "E-Commerce Medallion Pipeline"
category: "Ingeniería de datos · Orquestación"
shortDescription: "Pipeline de datos end-to-end que simula dos años de pedidos de un e-commerce llegando día a día y los procesa en capas Bronze, Silver y Gold hasta un star schema listo para análisis, con Polars, Pandera, dbt, DuckDB y Airflow."
description: 'Pipeline de ingeniería de datos sobre el dataset público de Olist (~100 mil pedidos reales de Brasil, 2016–2018). Un replay hace que cada pedido "llegue" el día de su compra y vuelva a llegar cada día en que cambia de estado, como lo vería un pipeline en producción, y Airflow procesa los 774 días en tres capas: **Bronze** (copia fiel y trazable de la fuente), **Silver** (datos validados, reconstruidos a la fecha de cada día) y **Gold** (star schema en DuckDB construido con dbt). No es solo mover datos de un lado a otro: el objetivo es demostrar lo que hace confiable a un pipeline — reprocesos idempotentes, linaje por fila, validación que detiene todo ante datos rotos, un Gold incremental probado idéntico al full refresh y 45 decisiones de diseño documentadas como ADR.'
technologies:
  [
    "Python",
    "Polars",
    "Pandera",
    "dbt",
    "DuckDB",
    "Airflow",
    "PostgreSQL",
    "Docker",
    "GitHub Actions",
    "Pytest",
    "uv",
    "Ruff",
    "MyPy",
  ]
githubUrl: "https://github.com/ayorick23/ecommerce-medallion-pipeline"
disciplines: ["data-engineering"]
featured: true
status: "published"
date: 2026-09-16
order: 3
coverKind: "medallion"
ogImage: "/og/ecommerce-medallion-pipeline-es.png"
metrics:
  - label: "Días simulados en Airflow"
    value: "774"
  - label: "Pedidos procesados"
    value: "99,441"
  - label: "Tests de pytest"
    value: "354"
  - label: "Cobertura de tests"
    value: "93%"
  - label: "Decisiones (ADRs)"
    value: "45"
sections:
  - heading: "Contexto y problema de negocio"
    body: "Un e-commerce recibe cada día pedidos, pagos y reseñas, y cada pedido cambia de estado con el tiempo: comprado, aprobado, despachado, entregado. El equipo de análisis necesita responder preguntas de ventas, tiempos de entrega y satisfacción, y necesita que las respuestas sean **confiables**:\n\n1. Que un reproceso no duplique ventas.\n2. Que un dato roto no llegue a un reporte.\n3. Que cualquier cifra se pueda rastrear hasta el archivo y la corrida que la originó.\n\nEl dataset de Olist es una foto estática tomada al final. El proyecto la convierte en un flujo: un *replay* hace que cada pedido llegue el día de su compra y vuelva a llegar cada día en que cambia de estado."
  - heading: "Enfoque de la solución"
    body: "Tres principios guiaron el diseño:\n\n- **Cada capa tiene un solo trabajo.** Bronze no corrige nada, Silver no modela y Gold no valida tipos: cada problema tiene un único lugar donde arreglarse.\n- **Fallar es mejor que propagar.** Una violación estructural detiene el pipeline completo, sin escribir nada a medias. No hay modo \"seguir con warnings\".\n- **Toda decisión no trivial se escribe antes de implementarse.** Las **45 ADRs** registran qué se decidió, qué alternativas se descartaron y por qué; cuando una decisión cambió, una ADR nueva superó a la anterior.\n\nEl trabajo se organizó en 9 fases, cada una con un criterio de \"hecho\" verificable y una revisión antes de avanzar. La lógica de cada capa vive en funciones Python puras o en el proyecto dbt, *desacoplada de Airflow*: se prueba en segundos, sin levantar un scheduler."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/architecture-es.webp"
        alt: "Diagrama de arquitectura: los CSV de Olist entran a Bronze, Silver y Gold dentro de una corrida diaria de Airflow; Bronze y Silver escriben Parquet y Gold escribe un warehouse de DuckDB que se consulta con SQL, notebooks o BI"
        caption: "Una corrida de Airflow por día simulado: Bronze con Polars, Silver con Polars y Pandera, Gold con dbt sobre DuckDB."
  - heading: "Bronze: la llegada día a día"
    body: "Bronze guarda por día una copia fiel de lo que llegó: todo como texto (*schema-on-read*), particionado por `dia_simulado` y con linaje por fila (`ingested_at`, `source_file` y un `batch_hash` SHA-256 del contenido). Reprocesar un día reemplaza su partición de forma atómica, escribiendo primero en un área de staging: un reproceso **nunca duplica filas ni deja archivos a medio escribir**.\n\nLas fuentes se validan al cargarlas: un CSV inexistente, sin encabezado o sin una columna requerida es un fallo determinista, y Airflow no lo reintenta — reintentar un error de datos solo demora la alerta."
  - heading: "Silver: una foto confiable a la fecha D"
    body: "Silver no se actualiza con merges: se **reconstruye completo \"a la fecha D\"** desde Bronze, sin estado entre corridas, y oculta todo evento posterior a D aunque la fuente ya lo traiga. Reconstruir Silver al 2017-06-11 da exactamente lo que se sabía ese día, *sin data leakage*.\n\nAhí viven las reglas de negocio con más matices:\n\n- **Historial de estados como SCD2**, con una sola versión vigente en cada instante. El 1.4% de los pedidos (1,382) trae timestamps fuera del orden lógico, como despachado antes de aprobado: en lugar de descartarlos, el SCD2 ordena por etapa y no deja que `valid_from` retroceda.\n- **Montos en `Decimal(18,2)`**, con un chequeo de formato que evita el truncado silencioso.\n- **Reseñas que llegan antes que su pedido** esperan hasta 120 días; después son huérfanas y detienen el pipeline.\n\nTodo se valida con Pandera y chequeos de claves foráneas antes de escribir. Ante cualquier violación, una sola excepción lista **todas** las fallas y no se escribe nada."
  - heading: "Gold: modelo dimensional con dbt"
    body: "Gold es un star schema en DuckDB construido con dbt: tres hechos (`fct_pedidos`, `fct_pagos` y `fct_reviews` con su tabla puente) y cinco dimensiones. Las decisiones de modelado que más pesan:\n\n- **`fct_pedidos` como accumulating snapshot**: una fila por producto del pedido, que se actualiza a medida que el pedido avanza.\n- **`dim_cliente` como SCD2**: cada venta queda en la dirección de su momento. Si la tabla guardara solo la dirección actual, las ventas de quien se muda cambiarían de región retroactivamente.\n- **Dimensiones completas y hechos incrementales con marca de agua.** La garantía se prueba en lugar de suponerse: el Gold incremental día a día es **idéntico al full refresh**, fila por fila, en el replay completo.\n\nGold se construye sobre una copia del warehouse y se publica de forma atómica solo si pasan los **97 tests de datos y los 11 unit tests de dbt**. Si un test falla, Gold queda como estaba."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-dbt-lineage.webp"
        alt: "Grafo de linaje de dbt: las fuentes de Silver y los seeds pasan por los modelos de staging e intermediate hasta las dimensiones y los hechos, con los tests singulares al final"
        caption: "Linaje del proyecto dbt: cada fuente de Silver entra por su modelo de staging hasta las dimensiones y los hechos de Gold."
  - heading: "Orquestación con Airflow"
    body: "Un DAG, `medallion_diario`, corre `bronze(D) → silver(D) → gold(D)` una vez por día simulado, con un solo escritor y cada día solo si el anterior terminó bien. El pipeline corre en un entorno virtual aparte del de Airflow, dentro de una imagen propia, y le comunica el resultado por código de salida:\n\n- **Código 3:** fallo por datos o configuración. No se reintenta y detiene el calendario en ese día, sin saltarlo.\n- **Cualquier otro código distinto de 0:** fallo transitorio. Se reintenta.\n\nEl replay completo corrió los **774 días** en Airflow sin un solo reintento, y su Gold final resultó idéntico al construido con full refresh."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-airflow-graph.webp"
        alt: "Vista Graph del DAG medallion_diario en Airflow para el último día del replay (2018-10-17), con las tareas bronze, silver y gold en success"
        caption: "El DAG en su último día simulado: bronze, silver y gold, en ese orden y con un solo escritor."
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-airflow-grid.webp"
        alt: "Vista Grid de Airflow con las últimas 365 corridas diarias del replay completo, todas en success, y una duración media de 33 segundos por corrida"
        caption: "Las últimas 365 corridas del replay en verde, con una duración estable de unos 33 segundos por día."
  - heading: "Testing y CI"
    body: "La suite prueba **propiedades** del pipeline, no solo que \"corra sin error\": recorre cada día del rango y comprueba que ningún evento posterior a D aparezca en Silver(D), o que el incremental sea igual al full refresh. Son **354 tests de pytest** con **93% de cobertura**, más 4 escenarios en Airflow real (fallos, reintentos, reprocesos y alertas). Una matriz de casos borde por capa (batch vacío, duplicados, columnas faltantes, tipos inválidos, disparo de fail-fast) indica qué test cubre cada caso, y un test verifica que cada cita de la matriz exista.\n\nLa CI de GitHub Actions corre en cada push: lint, formato, type-checking estricto, formato del SQL de dbt, la suite con cobertura y los escenarios en Airflow dentro de la imagen."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-github-actions-ci.webp"
        alt: "Run de GitHub Actions del workflow ci.yml al mergear la Fase 8, con los jobs quality (6 min 1 s) y airflow (16 min 41 s) en verde"
        caption: "Un run real de la CI: quality (lint, tipos y pytest) y airflow (los escenarios en Airflow real dentro de la imagen)."
  - heading: "Contenerización y reproducibilidad"
    body: "Airflow corre con Docker Compose (LocalExecutor y Postgres como metastore) sobre una imagen propia que instala el pipeline en su propio entorno virtual con `uv sync --locked`: las versiones que corren en Airflow son exactamente las del lockfile.\n\nUn repo que solo corre en la máquina de su autor no está terminado. Por eso el proyecto se validó con un **ensayo desde cero**: un clon limpio, con las cachés vacías y la imagen construida sin caché, siguiendo solo la documentación. El backfill de 150 días terminó con 150 corridas en `success` y un Gold idéntico al full refresh. Los CSV de entrada se verifican con checksums SHA-256, porque un archivo distinto con las mismas columnas pasaría la validación y daría otras cifras."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-docker-containers.webp"
        alt: "Docker Desktop con el proyecto medallion-replay: los contenedores airflow-webserver y airflow-scheduler (imagen medallion-airflow:local) y postgres en ejecución"
        caption: "El stack de Airflow con Docker Compose: webserver y scheduler sobre la imagen propia, y Postgres como metastore."
  - heading: "Qué responde Gold"
    body: "Cinco preguntas de negocio quedaron respondidas con SQL plano sobre el warehouse, con un test que las corre en cada push para que un cambio en los marts no las rompa en silencio. La más clara: **el cliente castiga el retraso con fuerza**.\n\n- Un pedido a tiempo recibe una nota promedio de **4.29**, y solo el 6.6% de sus reseñas son de una estrella.\n- Con 1 a 3 días de retraso, la nota cae a **3.29**.\n- Con más de una semana de retraso, la mayoría de las reseñas son de una estrella (70.4% entre 8 y 14 días).\n\nLas entregas tardías tampoco se reparten por igual: el promedio nacional es de 6.8%, pero el norte y el nordeste de Brasil lo duplican, y en Maranhão llega tarde uno de cada seis pedidos."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-dbeaver-reviews-delay.webp"
        alt: "Consulta SQL en DBeaver sobre el Gold del replay completo: reseñas, nota promedio y porcentaje de una estrella según los días de retraso de la entrega"
        caption: "La consulta en DBeaver sobre el Gold real: a más días de retraso, peor nota y más reseñas de una estrella."
  - heading: "Retos técnicos y cómo se resolvieron"
    body: "Los problemas más valiosos no fueron los previstos, sino los que encontraron las pruebas — cada uno con su diagnóstico, no solo con su arreglo:\n\n1. **Un bug que solo apareció en el replay completo.** Olist no tiene reseñas hasta el 2016-10-02: Bronze no escribía particiones vacías y Silver tomaba \"ninguna partición\" por \"Bronze no ingerido\". Ahora Bronze escribe la partición de cada día aunque esté vacía, y un test nuevo corre Bronze y Silver día por día.\n2. **Una marca de agua que bloqueaba un hecho para siempre.** Si un hecho incremental quedaba vacío el primer día, `max()` daba `NULL`, y como `x > NULL` nunca es verdadero, el hecho no volvía a cargar nada. Se corrigió con una macro que cae a una fecha mínima.\n3. **Un comparador que nunca había detectado una diferencia.** Las pruebas de \"incremental == full refresh\" dependían de un comparador cuyas ramas de error nunca se habían ejecutado. Se agregaron tests con warehouses que difieren a propósito y se rompió el comparador de tres maneras para ver cada test en rojo.\n4. **Lo que encontró el ensayo desde cero.** Seguir la documentación en otra máquina destapó un carácter que rompía la salida en Windows y una imagen que construía con una versión de uv distinta a la fijada. Ninguno se veía en la máquina de desarrollo."
  - heading: "Desarrollo asistido con IA"
    body: "Desarrollé este proyecto con **Claude Code** como agente de desarrollo, en un esquema de mentoría: primero el diseño y la discusión, después el código. Las decisiones de arquitectura las tomé en conjunto con el agente y quedaron como ADRs; ningún cambio entró sin mi revisión, y cada fase se cerró con una revisión de su criterio de \"hecho\".\n\nCon el tiempo, el contexto del agente se volvió una pieza de ingeniería más, versionada en la carpeta `.claude` del repositorio:\n\n- Un `CLAUDE.md` corto con lo que aplica siempre, y **reglas por carpeta** (por ejemplo, las convenciones de dbt) que solo cargan al tocar esos archivos.\n- **Skills** propias: `/retomar` reconstruye el estado del proyecto desde git, los PRs y el plan por fases al empezar cada sesión, y `/nueva-adr` redacta una ADR con su numeración e índice.\n- Un **hook** con sus propios tests que bloquea commits y push sobre `main` antes de que el comando se ejecute: *lo que no puede fallar se hace cumplir, no se pide*."
  - heading: "Resultados y aprendizajes"
    body: "El resultado es un pipeline donde cada número de un reporte se puede rastrear hasta el archivo fuente y la corrida que lo produjo. Cualquier día se puede reprocesar con el mismo resultado, y un dato roto detiene todo antes de llegar a Gold. Las garantías importantes — idempotencia, ausencia de data leakage, incremental igual a full refresh, reproducibilidad desde cero — están **probadas, no supuestas**.\n\nLo que me llevo:\n\n- **Probar el pipeline completo temprano.** El bug de las particiones vacías existía desde la Fase 3 y solo apareció en la Fase 5, con el primer replay de punta a punta.\n- **Probar los tests.** Un comparador que nunca falló no demuestra nada: ver cada test en rojo al menos una vez pasó a ser una práctica del proyecto.\n- **La documentación también es código.** La matriz de casos borde, los enlaces y las consultas de negocio tienen tests que fallan si quedan desactualizados."
---
