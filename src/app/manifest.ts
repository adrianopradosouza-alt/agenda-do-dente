import type { MetadataRoute } from "next";

/** Nome e ícone usados quando alguém adiciona o sistema à tela inicial do celular ou tablet. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Agenda do Dente",
    short_name: "Agenda do Dente",
    lang: "pt-BR",
    start_url: "/app",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#0f766e",
    icons: [
      { src: "/marca/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/marca/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/marca/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
