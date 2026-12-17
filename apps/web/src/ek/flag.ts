// Set only by the explicit loopback server on its built index.html.
export const ekLocalPreview =
  typeof document !== "undefined" &&
  ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname) &&
  document
    .querySelector('meta[name="ek-local-preview"]')
    ?.getAttribute("content") === "1";
