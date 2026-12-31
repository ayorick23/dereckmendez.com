export interface AnalyticsEvent {
  name: string;
  data: Record<string, string>;
}

/** What a click on a link means, or null when it only leads to another page (Umami already counts those). */
export function linkEvent(href: string, siteOrigin: string): AnalyticsEvent | null {
  let url: URL;
  try {
    url = new URL(href, siteOrigin);
  } catch {
    return null;
  }
  // The address itself is not sent.
  if (url.protocol === "mailto:") return { name: "Contacto", data: { canal: "correo" } };
  if (!url.protocol.startsWith("http")) return null;

  if (url.origin === siteOrigin) {
    if (url.pathname.startsWith("/cv/")) return { name: "CV", data: { archivo: url.pathname.slice(4) } };
    const certificate = url.pathname.match(/^\/certificates\/(.+)\.pdf$/);
    return certificate ? { name: "Certificado", data: { id: certificate[1] } } : null;
  }

  const host = url.hostname.replace(/^www\./, "");
  const depth = url.pathname.split("/").filter(Boolean).length;
  if (host === "linkedin.com" && url.pathname.startsWith("/in/"))
    return { name: "Contacto", data: { canal: "linkedin" } };
  if (host === "github.com" && depth === 1) return { name: "Contacto", data: { canal: "github" } };
  return { name: "Enlace externo", data: { url: `${host}${url.pathname.replace(/\/$/, "")}` } };
}
