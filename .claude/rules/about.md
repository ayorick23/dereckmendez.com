---
paths:
  - "src/components/views/AboutView.astro"
  - "src/components/Certificates.astro"
  - "src/components/PersonaSelect.astro"
  - "src/scripts/certificates.ts"
  - "src/scripts/cube-scenes.ts"
  - "src/scripts/persona.ts"
  - "src/scripts/persona-models.ts"
  - "src/data/certificates.ts"
  - "src/data/persona.ts"
  - "scripts/render-certificates.py"
  - "public/certificates/**"
  - "src/assets/certificates/**"
---

# Sobre mí: hero, diplomas y personaje

Rediseño del 2026-12-30, definido con Dereck sobre una maqueta (`desing_reference/prototipos/about-piramide-y-diplomas/`,
fuera de git). Tres secciones: hero, diplomas y "Mismo jugador, distintos modos". La formación universitaria se quitó de
aquí a propósito (ya está en Trayectoria); sus textos siguen en `about.education` porque los usan el Gantt y las ramas.

## Hero (escena `pyramid` de `cube-scenes.ts`)

- Mismo motor que la portada (`hero-cube.ts`); lo que cambia es la escena. **Invertido**: cubo a la izquierda, foto y
  texto a la derecha, para diferenciarlo de la portada. En celular va primero el texto.
- **Cubo espejo** de un solo color (capas de distinto grosor, `extents`): sale entero, se desarma y se ordena.
- **Plataforma por terrazas** (referencia "The Lambda deep learning blog (8)"): primera fila punteada, segunda de línea
  sólida continua, de la tercera en adelante punteadas. Cada terraza sigue por debajo de la de arriba y asoma por los
  huecos. Llega a los dos bordes de la pantalla y detrás del texto baja al 20 %. Dereck rechazó la versión con la
  plataforma recortada solo hacia un lado y la de un triángulo de cubos sólidos al frente.

## Diplomas (`Certificates.astro` + `certificates.ts`)

- Fila vista desde arriba: el de enfrente **cae hacia el espectador** como ficha de dominó y el siguiente toma su lugar
  (pin 1042724119993667624, revisado cuadro a cuadro). Todos los certificados, en bucle.
- Se pasan **solo con las flechas o con clic** en uno de atrás. Sin rueda ni arrastre (pedido de Dereck). Clic en el de
  enfrente lo abre en grande.
- Los diplomas llevan el protagonismo: los detalles van en una columna angosta de 300px. El tamaño de la tarjeta depende
  también del alto de la pantalla para que la fila entera quepa bajo el nav.
- `perspective` debe ir en el padre directo de las tarjetas (`.dm-certs__row`) o no hay 3D.

## Personaje (`PersonaSelect.astro` + `persona.ts` + `persona-models.ts`)

- Selección de personaje de juego de pelea: cada interés le cambia la ropa y los objetos, y al cambiar se desarma en
  cubitos. Intereses e íconos en `src/data/persona.ts`; nombres y textos en `about.persona.modes`; figura y objetos en
  `persona-models.ts`. El personaje se basa en la foto de Dereck (pelo a los lados con raya al medio,
  cuello blanco y suéter negro). Sin lentes, barba ni bigote y con zapatos blancos en todos los modos: así lo pidió él (2026-12-30).
- **Rendimiento**: de frente, cada parte se pinta una sola vez y se mueve como sprite (`drawSprites`); los cubitos reales
  solo se dibujan al girarlo o al desarmarse. Dibujarlo todo en cada paso ocupaba el 100 % de un celular lento.
- Se mueve a ~12 cuadros por segundo a propósito, como un juego retro.

## Datos y archivos

- PDF en `public/certificates/{id}.pdf` (sin espacios ni tildes); imagen de la pila en
  `src/assets/certificates/{id}.jpg` generada con `python scripts/render-certificates.py`
  (requiere `pip install pymupdf`). `id` = nombre del archivo.
- `title` es `{ es, en }`: `es` tal cual el diploma, `en` traducción. Descripciones "lo que
  aprendí" en `about.certificates.descriptions` de cada diccionario. `verifyUrl` solo con link
  real (Platzi, Udemy, Credly); `related` enlaza preparación ↔ certificación.
- Los tests de contenido exigen PDF + JPG + descripción en ambos idiomas.
