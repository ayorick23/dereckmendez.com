# Roadmap

Pendientes del portafolio. Es la fuente de verdad del "qué falta" (`/retomar` la lee): al
terminar algo se marca `[x]` en el mismo PR, y lo que ya no aplica se borra. Las decisiones
tomadas van a `docs/decisions/`, no aquí.

## Profesionalización técnica

Plan de 5 fases acordado el 2026-11-17.

### Fase 1: base segura

- [x] Dependencias al día, CI en PRs, Dependabot, página 404 bilingüe (PR #7).

### Fase 2: tests

- [x] Vitest (unitarios + contenido), Playwright e2e, filtro de audit con excepciones (PR #13).
- [x] Protección de `main`: ruleset `main-secure` (exige "Check, audit & build", prohíbe
      push forzado y borrar la rama).
- [x] Excepción de picomatch retirada (2026-12-28): ya no aparece en la auditoría. `domutils` se corrige con
      un `override` de `css-select` en `package.json`; quitarlo cuando `svgo` use `css-select` 7.

### Fase 3: calidad automática

- [x] ESLint + Prettier, axe (WCAG 2.1 AA), Lighthouse CI y verificador de links internos +
      externos semanal ([ADR 0015](decisions/0015-calidad-automatica-lint-formato-accesibilidad-links.md)).
- [ ] Rendimiento de la home en celular: Lighthouse ~67–79 (bloqueo del procesador ~1 s al
      arrancar la esfera y las portadas; el resto de páginas da 91–96). Mirarlo junto
      con el rediseño del hero, que reemplaza la esfera.

### Fase 4: observabilidad

- [ ] Analítica de visitas. Opciones evaluadas: Cloudflare Web Analytics (gratis, sin cookies,
      sin eventos propios), Umami/GoatCounter (eventos de secciones y clics), GA4 (excesivo y
      pide banner de cookies). Recomendación previa: Cloudflare.
- [ ] Captura de errores del navegador (`window.onerror` / `unhandledrejection`).

### Fase 5: orden del repo y contexto de Claude

- [x] `CLAUDE.md` corto + `.claude/rules`, skills, hook `guardia-git`, ADRs, este roadmap
      ([ADR 0014](decisions/0014-contexto-de-claude-versionado-en-el-repo.md)).
- [ ] Plantilla de PR.
- [ ] Hooks de pre-commit (lint-staged) cuando exista la fase 3.

## Rediseño

### Hero

- [ ] Hero nuevo (2026-12-06, en revisión): cubo Rubik de vidrio que sale de una **pared de
      cubos punteados** en isométrico de 30° (referencia "The Lambda deep learning blog (5)" en
      `desing_reference/elements/`), se ordena solo y gira lento; texto a la izquierda, pared a
      todo el ancho. Frase elegida: "Datos complejos, decisiones simples." (párrafo sin cambios).
      La maqueta con la alternativa de **pirámide** (referencia 8) quedó guardada en
      `desing_reference/prototipos/hero-cubo-pared-y-piramide/` para otra sección.
- [x] **Rendimiento en móvil** (2026-12-07, validado por Dereck en su celular): medido con CPU
      limitada, el cuello de botella era pintar píxeles, no el JavaScript ni el esmerilado
      (~10 %). Se bajó la densidad del canvas del cubo a 1.5× en pantallas < 1024 px, el vidrio
      se rellena con un patrón en vez de recorte + copia por pieza, y el giro automático va a
      30 fps en móvil. De 15 a ~23 fps en el peor caso emulado. Si vuelve a hacer falta: las
      líneas de contorno y brillo son lo que más pesa ahora, y el canvas aún cubre todo el hero.
- Reglas de Dereck para el hero (actualizadas 2026-12-06):
  - Texto a la izquierda dentro del contenedor, cubos a la derecha; la pared cruza la pantalla
    en diagonal y el texto va en el espacio libre. Reemplaza el layout centrado de X.jpg.
  - Interactivo y distintivo, no un fondo que "solo se mueve". Cada elemento con intención,
    relacionado con su historia.
  - Cubo sin datos (conceptual): nada de números ni etiquetas. Colores del Rubik adaptados al
    sitio, vidrio esmerilado con opacidad pareja (sin degradados), sin flotar.
- Ya rechazados, no volver a proponer: hero tipo dashboard con KPIs, flujo pregunta →
  decisión, retrato + chips, grilla de 90 países, esfera con nodos de analista (ronda 1);
  "Horizonte de datos", reporte en vidrio, gráfico combinado, reporte sobre rayas (ronda 2).
  Cubo OLAP con números y etiquetas de dimensiones sobre sus caras (ronda 3: "ensucia").

### Sobre mí

- [ ] Hero de la página (decidido 2026-12-06): usar la **pirámide de cubos punteados** de la
      maqueta `desing_reference/prototipos/hero-cubo-pared-y-piramide/` (isométrico de 30°, el
      cubo sube desde el hueco central), más otros elementos por definir. Las dos propuestas
      anteriores (A: carrusel de tarjetas detrás de la foto; B: cifras a los lados) no
      convencieron: siguen sin commit en la carpeta y se descartan al rehacer el hero.
- [ ] Rediseño del resto de la página:
  - Quitar la línea de tiempo de la formación universitaria: ya está en Experiencia.
  - Agregar otros elementos (por definir con Dereck).
  - Cambiar cómo se muestran los certificados (sin el efecto de vinilos, que ya no le gusta).
  - Actualizar el listado: Dereck hizo más cursos; pedirle los datos y el PDF de cada uno
    (`/nuevo-certificado`).
- [ ] Usar ahí los elementos de identidad de Dereck que no van en el hero: nodos y conexiones
      (Obsidian), LEGO y rompecabezas, videojuegos de pelea retro en pixel art (idea: una
      pantalla de selección de personaje). Espacio/estrellas le gusta pero lo ve "quemado".
- [ ] Fotos (Dereck aún no las elige).
- [ ] Descripciones finales de "lo que aprendí" (las actuales son borrador basado en el título
      del curso, salvo Cisco, que sale del diploma).
- [ ] Nombre oficial del título técnico (provisional: "Técnico en Desarrollo de Software y
      Ciencia de Datos", en `about.education.milestones.technician`).

### Proyectos

- [ ] En cada caso de estudio, mostrar las tecnologías usadas como **carrusel de íconos con
      nombre**, reutilizando la idea de la cinta de herramientas de la página de inicio
      (`dm-marquee` en `HomeView.astro`), para que se vea más interactivo.

### Animaciones al hacer scroll

Inspiradas en el pin que eligió Dereck (https://ca.pinterest.com/pin/314477986505471852/); se
evalúan una por una. Primera tanda cerrada el 2026-12-10 (rama `feat/animacion-cascada`).

- [x] Las entradas casi no se notaban: ahora el contenido sube 56 px en 1 s al pasar el 85 % de
      la pantalla, con 90 ms entre elementos (`data-reveal`, `data-reveal-children` en
      `src/scripts/reveal.ts`).
- [x] Títulos palabra por palabra (`data-reveal-words`, 70 ms por palabra).
- [x] Tarjetas en fila desde la derecha (`data-reveal-children="side"`): recorrido largo en
      escritorio y corto en < 1024 px, porque el largo ensancha la página. Dereck decidió **no**
      agregar `overflow-x: clip` en `html` por ahora.
- [ ] Tarjeta de Contacto que crece del 86 % a su tamaño con el scroll (`HomeView.astro`).
      Hecha, falta que Dereck la valide.
- Pendientes para otra tanda:
  - [ ] Texto que se ilumina palabra por palabra con el scroll (una frase protagonista).
  - [ ] Imagen que crece al entrar (foto de "Sobre mí" en el inicio, capturas de los casos).
  - [ ] Relleno circular al pasar el cursor por las tarjetas de proyectos (opcional).
- Descartadas: columnas verticales opuestas (no hay testimonios) y la maqueta inclinada.
- Sin tocar todavía: la página Sobre mí (se va a rediseñar) y la de Experiencia.

### Contacto

- [x] La nebulosa WebGL se reemplazó por un grafo de conexiones estilo Obsidian (opción A).

## Contenido

- [ ] **OdontoTrack:** capturas que quedaron fuera (originales en
      `desing_reference/odontotrack-capturas-originales/`): el directorio de pacientes muestra un DUI y
      un teléfono que no tienen formato de prueba (fila "Henry Méndez") y el registro de cuenta usa
      como ejemplo un correo con formato de carnet real. Usarlas solo si Dereck confirma que son
      ficticios o tras difuminar esos datos. Falta también confirmar si el sistema ya está en uso o en
      piloto (el caso de estudio dice "en desarrollo activo").

- [ ] **Medallion:** el README de ese repo dice que Gold (star schema en dbt, 97 tests) ya
      está construido y que falta Airflow; el caso de estudio todavía dice que Gold no se
      alcanzó y la tarjeta muestra "GOLD pronto". Confirmar con Dereck y actualizar.
- [ ] Portadas reales (`coverImage`) cuando haya capturas: hoy ningún proyecto tiene.
- [ ] "Explorando ahora" (`exploringTools`) queda oculto hasta que haya algo que poner.

## Mantenimiento

- [x] PRs de Dependabot de GitHub Actions (#8–#11, #15) fusionados; los deploys siguen en verde.
- [x] PR #12 (TypeScript 7) cerrado; Dependabot ignora los saltos mayores de TypeScript hasta
      que `@astrojs/check` los soporte.
