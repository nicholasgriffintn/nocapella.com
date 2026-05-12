import { handleReactionsRequest } from "./reactions.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/reactions") {
      return handleReactionsRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
