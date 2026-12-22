import { createFileRoute } from "@tanstack/react-router";
import { LudoDost } from "@/components/ludo/LudoDost";

export const Route = createFileRoute("/ludo-dost")({
  validateSearch: (search: Record<string, unknown>) => ({
    room: typeof search["room"] === "string" ? search["room"].toUpperCase() : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Ludo Dost — NO QUIT AI" },
      {
        name: "description",
        content:
          "Play quick Ludo with a friend on NO QUIT AI — room chat and live voice while you play. Diamonds are game test points with no monetary value.",
      },
      { property: "og:title", content: "Ludo Dost — NO QUIT AI" },
      {
        property: "og:description",
        content: "Quick 2-player Ludo with a friend: chat, live voice and diamond test points.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LudoDostPage,
});

function LudoDostPage() {
  const { room } = Route.useSearch();
  return <LudoDost initialRoom={room} />;
}
