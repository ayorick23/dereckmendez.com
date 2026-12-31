# 0017. Analítica de visitas con Umami Cloud

**Estado:** Aceptada
**Fecha:** 2026-12-30

## Contexto

Dereck va a compartir el sitio en LinkedIn y quiere saber cuánta gente entra, de dónde llega y con qué interactúa más.
El sitio es estático, en GitHub Pages, sin backend ni banner de cookies.

## Decisión

Umami Cloud, plan gratis (Hobby, según umami.is/pricing el 2026-12-30: 100 000 eventos al mes, 1 sitio, 6 meses de
historial, eventos propios incluidos). El id del sitio está en `src/data/analytics.ts`; vacío, no se carga nada. Además
de las páginas vistas se mandan eventos: secciones vistas en la portada, contacto, CV, certificados, enlaces externos,
libros, filtro de herramientas, botones del cubo, modo del personaje y diplomas ampliados.

- **Solo cuenta `dereckmendez.com`** (`data-domains`): ni localhost ni las pruebas.
- **Sin cookies ni identidad:** no se manda el correo ni nada que diga quién es la persona.
- **Carga después de la página** (en `load`): un `async` en el HTML retrasaba `astro:page-load` y, con Umami lento, la
  página quedaba sin interacciones.

## Alternativas

- **Cloudflare Web Analytics** (recomendación anterior): no permite registrar con qué interactúan, que ahora es el pedido.
- **Google Analytics 4:** más de lo necesario, usa cookies y pide banner.

## Consecuencias

- Los bloqueadores de anuncios esconden una parte de las visitas: los números son un mínimo.
- No se sabe quién entró con nombre y apellido; ninguna herramienta de este tipo lo dice.
- El historial gratis dura 6 meses: lo que se quiera conservar hay que exportarlo.
