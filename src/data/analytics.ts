/**
 * Umami Cloud (ADR 0017). The id is public: it travels in the HTML of every page.
 * While it is empty the tracker isn't loaded and nothing is measured.
 */
export const analytics = {
  websiteId: "a91e445d-0a09-4392-a56e-9c3c7c00df8a",
  scriptUrl: "https://cloud.umami.is/script.js",
  /** Only visits to the real site count, not the ones to localhost. */
  domain: "dereckmendez.com",
} as const;
