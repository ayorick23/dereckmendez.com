# 0016. Biblioteca de notas publicada desde el vault de Obsidian

**Estado:** Aceptada
**Fecha:** 2026-12-10

## Contexto

Dereck tiene un vault de Obsidian público
([software-development-engineering-and-data-science](https://github.com/ayorick23/software-development-engineering-and-data-science))
con cheatsheets y mini cursos de su stack: 536 notas publicables en 31 carpetas, sin contar los
apuntes de la universidad. En GitHub se leen mal (wikilinks rotos, Mermaid y fórmulas sin
formato) y en Obsidian, sincronizar entre dispositivos es de pago. Quiere una sección del
portafolio para que otros aprendan con esas notas y para repasarlas él desde cualquier
dispositivo. Es solo lectura: sin ejercicios, cuentas ni backend.

Restricciones: Astro sin framework de UI ([0001](0001-astro-typescript-tailwind-sin-framework-ui.md)),
dos idiomas ([0002](0002-ingles-en-la-raiz-espanol-en-es.md)), copy en diccionarios
([0003](0003-copy-en-diccionarios-y-vistas-compartidas.md)), contenido real
([0004](0004-contenido-real-o-nada.md)) y GitHub Pages ([0008](0008-dominio-propio-cloudflare-dns-only.md)).

## Decisión

- **Sección "Library" / "Biblioteca"** en `/library` y `/es/library`, con un link en el menú.
  Cada carpeta de primer nivel es un libro; en `Python/`, cada subcarpeta es un libro y las notas
  de la raíz se parten en dos: "Fundamentos" (01–25) y "Avanzado" (26–62).
- **El vault es la única fuente del contenido.** El build lo descarga del repo público en cada
  corrida (sin submódulo ni copia). En local, `npm run dev` puede leer la carpeta de Obsidian
  directamente. Un `repository_dispatch` desde el repo de notas reconstruye el sitio al hacer
  push (fase 4).
- **Metadatos de presentación en el portafolio:** `src/data/library.ts` (carpeta, slug, ícono,
  categoría, orden, publicado) y títulos y descripciones en los diccionarios de i18n. Una nota
  se excluye con `publish: false` en su frontmatter; un libro se publica solo si está marcado.
- **Pipeline sobre Sätteri**, el procesador de Markdown por defecto de Astro 7 (escrito en Rust),
  con plugins propios en su API: wikilinks resueltos como Obsidian (ruta exacta, misma carpeta,
  nombre único, `aliases`; secciones comparadas sin puntuación si no coinciden exactas); fórmulas
  con KaTeX; **Mermaid convertido a SVG en el build**, una versión por tema, con
  `mermaid-isomorphic`; callouts y `==resaltado==`. Código con Expressive Code, que soporta
  Sätteri. Buscador con Pagefind.
- **Links rotos:** nunca se publican. Se muestran como texto y el build imprime un reporte; el
  build no falla por eso.
- **Idioma:** las notas no se traducen. Cada lección existe con la interfaz en inglés y en
  español; ambas copias declaran como canonical la de `/es/`, y la inglesa lleva la etiqueta
  "Content in Spanish", `lang="es"` en el artículo y queda fuera del sitemap y del buscador.
- **Transparencia:** la portada dice que son notas personales de estudio hechas con apoyo de IA,
  revisadas por Dereck, y que pueden tener errores.

## Alternativas consideradas

- **Submódulo de git:** cada cambio en las notas exigiría un commit en este repo, y como `main`
  pide PR y CI, ese commit no puede hacerse solo: cada nota editada terminaría en un PR manual.
- **Copiar las notas a este repo:** dos fuentes de verdad que se desincronizan.
- **Starlight o Quartz:** Starlight trae su propio diseño y su propio sistema de idiomas; Quartz
  es otro generador, es decir, otro sitio. Ninguno se siente parte del portafolio.
- **Volver al pipeline clásico de remark/rehype** (`unified()`): permitiría usar `remark-math`,
  `rehype-katex` y `rehype-mermaid` tal cual, pero es más lento para ~1.000 páginas y Astro 7 ya
  no lo usa por defecto. Sätteri parsea wikilinks y fórmulas de forma nativa; lo que falta son
  plugins pequeños.
- **Plugins genéricos de wikilinks:** solo buscan por nombre. No cubren las 10 notas que se
  llaman igual en carpetas distintas, los guiones largos en encabezados ni las tildes codificadas
  de dos formas que tiene el vault.
- **Mermaid en el navegador:** cargaría cientos de KB de JavaScript y dibujaría al abrir la
  página, el mismo tipo de carga que ya baja el rendimiento de la home en celular.
- **Fallar el build por un link roto:** un error de tipeo en una nota frenaría cualquier deploy
  del portafolio.
- **Una sola copia de cada lección, con la interfaz en el idioma del contenido:** un visitante en
  inglés pasaría a una interfaz en español al abrir una lección.

## Por qué

La biblioteca tiene que verse como parte del portafolio y no pedir trabajo manual: Dereck sigue
escribiendo en Obsidian como siempre y el sitio se actualiza solo. Lo que se puede resolver en el
build (links, diagramas) se resuelve ahí, para que el lector reciba páginas rápidas y sin links
muertos.

## Consecuencias

- El sitio pasa de decenas a ~1.000 páginas; el build tarda más (se mide en el MVP).
- El deploy instala Chromium para convertir Mermaid y depende de que GitHub responda al descargar
  el vault. Si una nota rompe el build, queda publicada la versión anterior.
- El mismo commit del portafolio puede producir un sitio distinto si cambiaron las notas.
- El aviso automático necesita un token de GitHub de alcance mínimo guardado como secreto en el
  repo de notas.
- Dependencias nuevas: `astro-expressive-code`, `katex`, `mermaid-isomorphic` y `pagefind`. Los
  plugins de Sätteri usan una API propia (no la de remark/rehype): un plugin del ecosistema
  unified no se enchufa directo.
- Un libro no tiene página propia (2026-12-28): se abre sobre su estante y de ahí se pasa a la primera lección.
- Las ventanas de código siguen el tema del sitio (2026-12-30; antes eran oscuras en ambos), con dos temas de colores propios
  (`src/lib/library/code-theme.ts`) inspirado en el editor de Dereck. El tema original de VS Code (Bearded
  Theme) es GPLv3 y por eso no se copia. Al cambiar ese estilo hay que correr `npx astro build --force` (o
  `npx astro dev --force`): Astro guarda en caché las notas ya convertidas.
- Excalidraw y los apuntes de la universidad quedan fuera hasta fases posteriores.
- El plan por fases y lo pendiente está en `docs/roadmap.md`, sección "Biblioteca".
