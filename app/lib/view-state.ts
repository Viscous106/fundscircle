/**
 * What a screen backed by a query should show. react-query marks a query as errored when a background refresh fails, even
 * though the last good data is still there; swapping the page for an error screen would wipe whatever the person is in the
 * middle of (a success message, a half-filled form). Only a query with nothing to show is an error.
 */
export const viewState = (q: { data: unknown; isPending: boolean; isError: boolean }): "loading" | "error" | "ready" =>
  q.data !== undefined ? "ready" : q.isError ? "error" : "loading";
