// One error shape for every API route, so the frontend can handle errors the same way everywhere.

import type { ApiError } from "./contract";
const codes: Record<number, string> = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "too_large",
  415: "unsupported_media",
  422: "unprocessable",
  429: "rate_limited",
  500: "internal_error",
  502: "upstream_error",
  503: "unavailable",
};
/** A JSON error response: { error: { code, message } } with a code derived from the status. */
export function apiError(message: string, status: number, code = codes[status] ?? "request_failed") {
  return Response.json({ error: { code, message } } satisfies ApiError, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
