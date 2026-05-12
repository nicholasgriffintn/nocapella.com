import { handleReactionsRequest } from "./reactions.js";
import { handleVideoRequestsRequest } from "./video-requests.js";
import { handleVideosRequest } from "./videos.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/reactions") {
      return handleReactionsRequest(request, env);
    }

    if (url.pathname === "/api/videos") {
      return handleVideosRequest(request, env);
    }

    if (url.pathname === "/api/video-requests") {
      return handleVideoRequestsRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
