import { describe, expect, it } from "vitest";
import { linkEvent } from "../../src/lib/analytics-events";
import { socialLinks } from "../../src/data/social-links";

const SITE = "https://dereckmendez.com";
const event = (href: string) => linkEvent(href, SITE);

describe("linkEvent", () => {
  it("recognizes every contact channel, without sending the address", () => {
    const channels = socialLinks.map(({ href }) => event(href));
    expect(channels.map((e) => e?.name)).toEqual(["Contacto", "Contacto", "Contacto"]);
    expect(channels.map((e) => e?.data.canal)).toEqual(["github", "linkedin", "correo"]);
    expect(JSON.stringify(channels)).not.toContain("@");
  });

  it("recognizes the CV and the certificates", () => {
    expect(event("/cv/file-es.pdf")).toEqual({ name: "CV", data: { archivo: "file-es.pdf" } });
    expect(event("/certificates/some-course.pdf")).toEqual({ name: "Certificado", data: { id: "some-course" } });
  });

  it("names other sites without their query", () => {
    expect(event("https://github.com/ayorick23/some-repo/?tab=readme")).toEqual({
      name: "Enlace externo",
      data: { url: "github.com/ayorick23/some-repo" },
    });
  });

  it("leaves pages of the site to the page counter", () => {
    expect(event("/es/projects/")).toBeNull();
    expect(event("#contact")).toBeNull();
    expect(event("http://")).toBeNull();
  });
});
