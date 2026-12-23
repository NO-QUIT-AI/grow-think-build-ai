import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

/** Light loading screen while a tool route loads, instead of a blank dark flash. */
function RoutePending() {
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        background: "linear-gradient(180deg,#ecfdf5 0%,#ffffff 70%)",
        color: "#065f46",
        fontFamily: "system-ui, sans-serif",
        fontSize: 15,
      }}
    >
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 28, marginBottom: 8 }}>⏳</div>
        Loading… / Thoda intezaar karein
      </div>
    </div>
  );
}

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 1000 * 60 * 5, gcTime: 1000 * 60 * 60, refetchOnWindowFocus: false },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: RoutePending,
    defaultPendingMs: 150,
    defaultPendingMinMs: 300,
  });

  return router;
};
