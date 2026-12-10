// Worker entry for the live site (jejubyeokhwa.gmleuning.workers.dev).
// Static files in site/ are served by Cloudflare directly and never reach this code
// (see "run_worker_first" in wrangler.jsonc); only /api/* requests run here, which keeps
// ordinary visits free and unlimited. The admin logic itself lives in functions/api/[[path]].js.
import { onRequest } from "../functions/api/[[path]].js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const path = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
      return onRequest({ request, env, params: { path } });
    }
    return env.ASSETS.fetch(request);
  },
};
