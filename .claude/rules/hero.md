---
paths:
  - "src/components/HeroCube.astro"
  - "src/scripts/hero-cube.ts"
  - "src/scripts/cube-scenes.ts"
  - "src/components/SocialLinks.astro"
---

# Hero: cubo Rubik que sale de la pared

Contexto: [ADR 0007](../../docs/decisions/0007-canvas-2d-propio-sin-threejs.md) (canvas 2D propio,
sin Three.js). Estado y reglas de Dereck en `docs/roadmap.md` (sección Rediseño → Hero).

- **Dos escenas, un motor**: `hero-cube.ts` dibuja y `cube-scenes.ts` define la estructura, el recorrido y la forma del
  cubo. `wall` es la portada (esta regla); `pyramid`, el hero de Sobre mí (regla `about`). Al tocar el motor, revisar las dos.
- **Isométrico de 30°** (medido en las referencias): verticales a 90°, los otros dos ejes a 30°.
  Proyección paralela, sin perspectiva: así las piezas no se deforman al girar.
- **Pared**: cubos punteados que solo muestran sus aristas visibles (cada cubo, opaco, tapa las
  de atrás). Cruza la pantalla en diagonal; se dibuja una vez por resize/tema en `data-cube-bg`.
  En pantallas angostas se desvanece hacia arriba para no ensuciar el texto.
- **Entrada**: el cubo arranca al ras del hueco de 3×3 y se desliza en diagonal hacia abajo a la
  izquierda (+z). Lo que sigue dentro de la pared se recorta contra su plano frontal, no se
  desvanece. Luego se ordena solo y gira lento; la pausa es al arrastrar o pasar el cursor.
- **Cada pieza es un solo cubo**: la silueta es el contorno del cubo interior agrandado por un
  círculo (radio constante), con las caras pintadas dentro, color plano y opacidad pareja sobre
  una copia desenfocada de la pared (vidrio esmerilado). Sin degradados: Dereck los rechazó porque
  cada pieza se veía con distinta transparencia.
- **Posición**: el CSS decide la zona (`[data-cube-slot]`, columna derecha con proporción
  `1.15fr_1fr` para que el texto respire) y de su centro cuelga la pared. Dentro de la pared, el
  hueco del cubo está en `SOCKET` (`cube-scenes.ts`), en celdas: Dereck lo eligió una celda a la
  derecha y una arriba del centro (2026-12-06), para que el cubo quede cerca del margen derecho.
  Los botones siguen al cubo.
- **Interacción**: arrastrar sobre una pieza (cursor de dedo) gira su capa: de los dos ejes de esa
  cara, el que mejor sigue el gesto; la capa sigue al cursor y al soltar encaja en el cuarto de
  vuelta más cercano. Arrastrar en el anillo alrededor del cubo (cursor de mano) lo gira entero;
  fuera de ese anillo no pasa nada. Toda vuelta (también las del usuario) queda en `history`, así
  "Ordenar" la rebobina; "Mezclar" está siempre disponible y suma vueltas. En touch, un gesto que
  empieza sobre una pieza no hace scroll (`touchstart` con `preventDefault`).
- **Extras** (pedidos por Dereck el 2026-12-06): pista permanente bajo el cubo ("Arrastra una pieza…"); celebración en onda solo si lo resuelve a mano
  (no con "Ordenar"); pulsación larga = vista explotada (mientras se mantiene, arrastrar la gira); vibración en móvil al encajar una capa,
  al explotar y al celebrar; al hacer scroll el cubo se alinea con la pared y vuelve a su hueco
  (medido sobre el propio slot, para que en móvil no se esconda mientras bajas a verlo).
- **Manchas de color** (`dm-hero-aurora`, en `HeroCube.astro`): van entre la pared y el cubo, para
  teñir los cubos punteados; Dereck veía la pared demasiado blanca/negra sin ellas.
- **Móvil**: debajo de 1024px el slot va bajo el texto y el cubo se centra en él (la pared cuelga
  del cubo, no del slot).
- Colores en `global.css` (`--cube-*`, ambos temas; en claro el vidrio es casi neutro y las caras más densas, `--cube-face-alpha`, porque sobre blanco se veían lavados). Con `prefers-reduced-motion` aparece ya
  afuera y ordenado, sin giro automático.
- Íconos de GitHub/LinkedIn del hero: sin animación (Dereck quitó el brillo pulsante el 2026-12-06).
