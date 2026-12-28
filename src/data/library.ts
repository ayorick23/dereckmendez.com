/**
 * Library books (ADR 0016). Each book is one vault folder; `range` keeps only notes whose order prefix falls
 * inside it (the root of Python/ is split in two books). Titles and descriptions live in the i18n copy.
 *
 * `tool` names an entry of src/data/tools.ts: the book borrows its icon and brand color (the spine's tint).
 * Books whose subject is not a tool in that list give their own `icon` (monochrome, ADR 0005) and `tint`.
 */
export const COLLECTIONS = ["analytics", "python-data", "ml", "data-eng", "quality"] as const;
export type CollectionId = (typeof COLLECTIONS)[number];

export interface Book {
  slug: string;
  folder: string;
  range?: [number, number];
  published: boolean;
  collection: CollectionId;
  tool?: string;
  icon?: string;
  tint?: string;
}

export const books: Book[] = [
  { slug: "sql", folder: "SQL", published: true, collection: "analytics", tool: "SQL", tint: "#c2414b" },
  { slug: "power-bi", folder: "Power BI", published: true, collection: "analytics", tool: "Power BI" },
  { slug: "dax", folder: "DAX", published: true, collection: "analytics", icon: "lucide:sigma", tint: "#c99a1e" },
  {
    slug: "people-analytics",
    folder: "People Analytics",
    published: true,
    collection: "analytics",
    icon: "lucide:users",
    tint: "#8f6fd8",
  },
  {
    slug: "applied-statistics",
    folder: "Estadística Aplicada",
    published: true,
    collection: "analytics",
    icon: "lucide:chart-bell-curve",
    tint: "#3f9e8f",
  },
  { slug: "duckdb", folder: "DuckDB", published: true, collection: "analytics", tool: "DuckDB" },
  {
    slug: "python-fundamentals",
    folder: "Python",
    range: [1, 25],
    published: true,
    collection: "python-data",
    tool: "Python",
  },
  {
    slug: "python-advanced",
    folder: "Python",
    range: [26, 62],
    published: true,
    collection: "python-data",
    tool: "Python",
    tint: "#2b5b8a",
  },
  { slug: "pandas", folder: "Python/Pandas", published: true, collection: "python-data", tool: "pandas" },
  { slug: "numpy", folder: "Python/NumPy", published: true, collection: "python-data", tool: "NumPy" },
  { slug: "polars", folder: "Python/Polars", published: true, collection: "python-data", tool: "Polars" },
  { slug: "matplotlib", folder: "Python/Matplotlib", published: true, collection: "python-data", tool: "Matplotlib" },
  { slug: "seaborn", folder: "Python/Seaborn", published: true, collection: "python-data", tool: "Seaborn" },
  { slug: "scipy", folder: "Python/SciPy", published: true, collection: "python-data", tool: "SciPy" },
  {
    slug: "sympy",
    folder: "Python/SymPy",
    published: true,
    collection: "python-data",
    icon: "lucide:square-function",
    tint: "#4f8a5b",
  },
  {
    slug: "machine-learning",
    folder: "Machine Learning",
    published: true,
    collection: "ml",
    icon: "lucide:brain-circuit",
    tint: "#b5486f",
  },
  { slug: "scikit-learn", folder: "Python/Scikit-learn", published: true, collection: "ml", tool: "scikit-learn" },
  {
    slug: "gradient-boosting",
    folder: "Python/Gradient Boosting",
    published: true,
    collection: "ml",
    tool: "LightGBM",
  },
  {
    slug: "optuna",
    folder: "Python/Optuna",
    published: true,
    collection: "ml",
    icon: "simple-icons:optuna",
    tint: "#3d63b8",
  },
  {
    slug: "calculus",
    folder: "Calculus Fundamentals",
    published: true,
    collection: "ml",
    icon: "lucide:infinity",
    tint: "#7a6a58",
  },
  { slug: "dbt", folder: "dbt", published: true, collection: "data-eng", tool: "dbt" },
  { slug: "airflow", folder: "Python/Airflow", published: true, collection: "data-eng", tool: "Airflow" },
  { slug: "docker", folder: "Docker", published: true, collection: "data-eng", tool: "Docker" },
  { slug: "kubernetes", folder: "Kubernetes", published: true, collection: "data-eng", tool: "Kubernetes" },
  { slug: "mlflow", folder: "Python/MLflow", published: true, collection: "data-eng", tool: "MLflow" },
  { slug: "dvc", folder: "Python/DVC", published: true, collection: "data-eng", tool: "DVC" },
  { slug: "fastapi", folder: "Python/FastAPI", published: true, collection: "data-eng", tool: "FastAPI" },
  { slug: "streamlit", folder: "Python/Streamlit", published: true, collection: "data-eng", tool: "Streamlit" },
  { slug: "git", folder: "Git", published: true, collection: "quality", tool: "Git" },
  { slug: "pytest", folder: "Python/Pytest", published: true, collection: "quality", tool: "pytest" },
  {
    slug: "pandera",
    folder: "Python/Pandera",
    published: true,
    collection: "quality",
    icon: "pandera_logo_white.png",
    tint: "#5a7d9a",
  },
  {
    slug: "simpy",
    folder: "Python/SimPy",
    published: true,
    collection: "quality",
    icon: "lucide:workflow",
    tint: "#9a6b3f",
  },
];

/** Books on the home page's shelf. The first five are what a phone has room for; the second one faces front. */
export const homeShelf = [
  "sql",
  "python-fundamentals",
  "power-bi",
  "machine-learning",
  "dbt",
  "pandas",
  "scikit-learn",
  "airflow",
  "docker",
  "git",
];
