import { createFileRoute } from "@tanstack/react-router";

import { QrShopMakerPage } from "@/components/nova/QrShopMakerPage";

/** Older route kept working: QR Menu Maker grew into QR Shop Maker
 * (every shop type), now also at /qr-shop-maker. Same page either way. */
export const Route = createFileRoute("/_authenticated/qr-menu-maker")({
  head: () => ({
    meta: [
      { title: "QR Shop Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "Make a QR catalog for any shop in minutes: restaurant menu, grocery, cloth, furniture, cars. Add items, photos and prices, publish, download the QR code.",
      },
      { property: "og:title", content: "QR Shop Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "QR catalog with WhatsApp order button for every shop. No coding.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QrMenuMakerRoute,
});

function QrMenuMakerRoute() {
  const { user } = Route.useRouteContext();
  return <QrShopMakerPage userId={user.id} />;
}
