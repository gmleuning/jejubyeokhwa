// Worker entry for the live site (jejubyeokhwa.gmleuning.workers.dev).
// Static files in site/ are served by Cloudflare directly and never reach this code
// (see "run_worker_first" in wrangler.jsonc). Two kinds of request run here:
//   /api/*    the admin API (functions/api/[[path]].js)
//   /data/*   the public data files, read from the photo storage (R2)
import { onRequest, serveData } from "../functions/api/[[path]].js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const path = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
      return onRequest({ request, env, params: { path } });
    }
    if (url.pathname.startsWith("/data/")) return serveData(request, env);
    return env.ASSETS.fetch(request);
  },
};
