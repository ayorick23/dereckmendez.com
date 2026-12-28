---
title: "E-Commerce Medallion Pipeline"
category: "Data Engineering · Orchestration"
shortDescription: "An end-to-end data pipeline that simulates two years of e-commerce orders arriving day by day and processes them through Bronze, Silver and Gold layers into an analysis-ready star schema, with Polars, Pandera, dbt, DuckDB and Airflow."
description: 'A data engineering pipeline built on Olist''s public dataset (~100k real orders from Brazil, 2016–2018). A replay makes each order "arrive" on its purchase date and arrive again every day its status changes, the way a production pipeline would see it, and Airflow processes all 774 days in three layers: **Bronze** (a faithful, traceable copy of the source), **Silver** (validated data, rebuilt as of each day) and **Gold** (a DuckDB star schema built with dbt). It isn''t just moving data around: the goal is to demonstrate what makes a pipeline trustworthy — idempotent reprocessing, row-level lineage, validation that stops everything on broken data, an incremental Gold proven identical to a full refresh, and 45 design decisions documented as ADRs.'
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
ogImage: "/og/ecommerce-medallion-pipeline-en.png"
metrics:
  - label: "Days simulated in Airflow"
    value: "774"
  - label: "Orders processed"
    value: "99,441"
  - label: "Pytest tests"
    value: "354"
  - label: "Test coverage"
    value: "93%"
  - label: "Decisions (ADRs)"
    value: "45"
sections:
  - heading: "Context and business problem"
    body: "An e-commerce business receives orders, payments and reviews every day, and each order changes status over time: purchased, approved, shipped, delivered. The analytics team needs to answer questions about sales, delivery times and satisfaction, and it needs those answers to be **trustworthy**:\n\n1. Reprocessing must never duplicate sales.\n2. Broken data must never reach a report.\n3. Any figure must be traceable back to the file and the run that produced it.\n\nThe Olist dataset is a static snapshot taken at the end. The project turns it into a flow: a *replay* makes each order arrive on its purchase date and arrive again every day its status changes."
  - heading: "Solution approach"
    body: "Three principles guided the design:\n\n- **Each layer has a single job.** Bronze fixes nothing, Silver doesn't model and Gold doesn't validate types: every problem has exactly one place to be fixed.\n- **Failing beats propagating.** A structural violation stops the whole pipeline without writing anything halfway. There's no \"continue with warnings\" mode.\n- **Every non-trivial decision is written down before it's implemented.** The **45 ADRs** record what was decided, which alternatives were discarded and why; when a decision changed, a new ADR superseded the old one.\n\nThe work was organized into 9 phases, each with a verifiable definition of \"done\" and a review before moving on. Each layer's logic lives in pure Python functions or in the dbt project, *decoupled from Airflow*: it's tested in seconds, without starting a scheduler."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/architecture.webp"
        alt: "Architecture diagram: the Olist CSVs flow into Bronze, Silver and Gold inside a daily Airflow run; Bronze and Silver write Parquet and Gold writes a DuckDB warehouse queried with SQL, notebooks or BI"
        caption: "One Airflow run per simulated day: Bronze with Polars, Silver with Polars and Pandera, Gold with dbt on DuckDB."
  - heading: "Bronze: day-by-day arrival"
    body: "Bronze stores a faithful copy of what arrived each day: everything as text (*schema-on-read*), partitioned by `dia_simulado` and with row-level lineage (`ingested_at`, `source_file` and a SHA-256 `batch_hash` of the content). Reprocessing a day replaces its partition atomically, writing to a staging area first: a reprocess **never duplicates rows or leaves half-written files**.\n\nSources are validated on load: a missing CSV, one without a header or without a required column is a deterministic failure, and Airflow doesn't retry it — retrying a data error only delays the alert."
  - heading: "Silver: a trustworthy snapshot as of day D"
    body: "Silver isn't updated with merges: it's **fully rebuilt \"as of day D\"** from Bronze, with no state between runs, and it hides every event after D even when the source already has it. Rebuilding Silver as of 2017-06-11 yields exactly what was known that day, *with no data leakage*.\n\nThat's where the most nuanced business rules live:\n\n- **Status history as SCD2**, with a single current version at any instant. 1.4% of orders (1,382) carry timestamps out of logical order, such as shipped before approved: instead of discarding them, the SCD2 orders by stage and never lets `valid_from` go backwards.\n- **Amounts as `Decimal(18,2)`**, with a format check that prevents silent truncation.\n- **Reviews that arrive before their order** wait up to 120 days; after that they're orphans and stop the pipeline.\n\nEverything is validated with Pandera and foreign-key checks before writing. On any violation, a single exception lists **every** failure and nothing is written."
  - heading: "Gold: dimensional model with dbt"
    body: "Gold is a DuckDB star schema built with dbt: three facts (`fct_pedidos`, `fct_pagos` and `fct_reviews` with its bridge table) and five dimensions. The modeling decisions that matter most:\n\n- **`fct_pedidos` as an accumulating snapshot**: one row per order item, updated as the order progresses.\n- **`dim_cliente` as SCD2**: each sale stays at the address of its time. If the table kept only the current address, the sales of someone who moves would change region retroactively.\n- **Full dimensions and incremental facts with a watermark.** The guarantee is proven rather than assumed: the day-by-day incremental Gold is **identical to a full refresh**, row by row, across the full replay.\n\nGold is built on a copy of the warehouse and published atomically only if the **97 data tests and 11 dbt unit tests** pass. If a test fails, Gold stays as it was."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-dbt-lineage.webp"
        alt: "dbt lineage graph: Silver sources and seeds flow through staging and intermediate models into the dimensions and facts, with the singular tests at the end"
        caption: "The dbt project's lineage: each Silver source enters through its staging model on the way to Gold's dimensions and facts."
  - heading: "Orchestration with Airflow"
    body: "A single DAG, `medallion_diario`, runs `bronze(D) → silver(D) → gold(D)` once per simulated day, with a single writer and each day only if the previous one succeeded. The pipeline runs in a virtual environment separate from Airflow's, inside a custom image, and reports its result through the exit code:\n\n- **Code 3:** a data or configuration failure. It isn't retried, and it stops the calendar on that day without skipping it.\n- **Any other non-zero code:** a transient failure. It's retried.\n\nThe full replay ran all **774 days** in Airflow without a single retry, and its final Gold turned out identical to the one built with a full refresh."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-airflow-graph.webp"
        alt: "Graph view of the medallion_diario DAG in Airflow for the replay's last day (2018-10-17), with the bronze, silver and gold tasks in success"
        caption: "The DAG on its last simulated day: bronze, silver and gold, in that order and with a single writer."
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-airflow-grid.webp"
        alt: "Airflow Grid view with the last 365 daily runs of the full replay, all in success, and a mean duration of 33 seconds per run"
        caption: "The replay's last 365 runs in green, with a steady duration of about 33 seconds per day."
  - heading: "Testing and CI"
    body: "The suite tests **properties** of the pipeline, not just that it \"runs without errors\": it walks every day in the range and checks that no event after D shows up in Silver(D), or that the incremental build equals the full refresh. That's **354 pytest tests** at **93% coverage**, plus 4 scenarios in real Airflow (failures, retries, reprocessing and alerts). An edge-case matrix per layer (empty batch, duplicates, missing columns, invalid types, fail-fast triggers) shows which test covers each case, and a test checks that every citation in the matrix exists.\n\nGitHub Actions CI runs on every push: lint, formatting, strict type-checking, dbt SQL formatting, the suite with coverage and the Airflow scenarios inside the image."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-github-actions-ci.webp"
        alt: "GitHub Actions run of the ci.yml workflow when merging Phase 8, with the quality (6 min 1 s) and airflow (16 min 41 s) jobs in green"
        caption: "A real CI run: quality (lint, types and pytest) and airflow (the real-Airflow scenarios inside the image)."
  - heading: "Containerization and reproducibility"
    body: "Airflow runs with Docker Compose (LocalExecutor, with Postgres as the metastore) on a custom image that installs the pipeline in its own virtual environment with `uv sync --locked`: the versions running in Airflow are exactly the lockfile's.\n\nA repo that only runs on its author's machine isn't finished. That's why the project was validated with a **from-scratch rehearsal**: a clean clone, with empty caches and the image built without cache, following only the documentation. The 150-day backfill ended with 150 runs in `success` and a Gold identical to the full refresh. Input CSVs are verified with SHA-256 checksums, because a different file with the same columns would pass validation and produce different figures."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-docker-containers.webp"
        alt: "Docker Desktop with the medallion-replay project: the airflow-webserver and airflow-scheduler containers (medallion-airflow:local image) and postgres running"
        caption: "The Airflow stack with Docker Compose: webserver and scheduler on the custom image, with Postgres as the metastore."
  - heading: "What Gold answers"
    body: "Five business questions are answered with plain SQL on the warehouse, with a test that runs them on every push so a change in the marts can't silently break them. The clearest one: **customers punish delays hard**.\n\n- An on-time order gets an average rating of **4.29**, and only 6.6% of its reviews are one star.\n- With a 1–3 day delay, the rating drops to **3.29**.\n- Past a week late, most reviews are one star (70.4% at 8–14 days).\n\nLate deliveries aren't evenly spread either: the national average is 6.8%, but Brazil's North and Northeast double it, and in Maranhão one in six orders arrives late."
    images:
      - src: "/projects/ecommerce-medallion-pipeline/screenshot-dbeaver-reviews-delay.webp"
        alt: "SQL query in DBeaver on the full-replay Gold: reviews, average rating and one-star share by days of delivery delay"
        caption: "The query in DBeaver on the real Gold: the later the delivery, the lower the rating and the more one-star reviews."
  - heading: "Technical challenges and how they were solved"
    body: "The most valuable problems weren't the anticipated ones but the ones the tests found — each with its diagnosis, not just its fix:\n\n1. **A bug that only showed up in the full replay.** Olist has no reviews until 2016-10-02: Bronze didn't write empty partitions and Silver read \"no partition\" as \"Bronze not ingested\". Bronze now writes every day's partition even when empty, and a new test runs Bronze and Silver day by day.\n2. **A watermark that blocked a fact forever.** If an incremental fact was empty on the first day, `max()` returned `NULL`, and since `x > NULL` is never true, the fact never loaded anything again. It was fixed with a macro that falls back to a minimum date.\n3. **A comparator that had never detected a difference.** The \"incremental == full refresh\" tests relied on a comparator whose error branches had never run. Tests with deliberately differing warehouses were added, and the comparator was broken on purpose three ways to see each test go red.\n4. **What the from-scratch rehearsal found.** Following the documentation on another machine uncovered a character that broke the output on Windows and an image that built with a different uv version than the pinned one. Neither showed up on the development machine."
  - heading: "AI-assisted development"
    body: "I built this project with **Claude Code** as a development agent, in a mentoring setup: design and discussion first, code second. I made the architecture decisions together with the agent and recorded them as ADRs; no change went in without my review, and each phase closed with a review of its definition of \"done\".\n\nOver time, the agent's context became one more piece of engineering, versioned in the repository's `.claude` folder:\n\n- A short `CLAUDE.md` with what always applies, plus **folder-scoped rules** (the dbt conventions, for example) that only load when those files are touched.\n- Custom **skills**: `/retomar` rebuilds the project's state from git, the PRs and the phase plan at the start of each session, and `/nueva-adr` drafts an ADR with its numbering and index.\n- A **hook** with its own tests that blocks commits and pushes to `main` before the command runs: *what can't fail is enforced, not requested*."
  - heading: "Results and takeaways"
    body: "The result is a pipeline where every number in a report can be traced back to the source file and the run that produced it. Any day can be reprocessed with the same result, and broken data stops everything before it reaches Gold. The guarantees that matter — idempotency, no data leakage, incremental equal to full refresh, reproducibility from scratch — are **proven, not assumed**.\n\nWhat I'm taking away:\n\n- **Test the whole pipeline early.** The empty-partition bug existed since Phase 3 and only surfaced in Phase 5, with the first end-to-end replay.\n- **Test the tests.** A comparator that never failed proves nothing: seeing every test go red at least once became a project practice.\n- **Documentation is code too.** The edge-case matrix, the links and the business queries have tests that fail if they go stale."
---
