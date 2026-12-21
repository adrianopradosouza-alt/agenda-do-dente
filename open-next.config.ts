import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Sem cache incremental em R2: as páginas internas são todas dinâmicas.
export default defineCloudflareConfig({});
