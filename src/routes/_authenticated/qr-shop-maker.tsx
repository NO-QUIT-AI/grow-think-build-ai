import { createFileRoute } from "@tanstack/react-router";

import { QrShopMakerPage } from "@/components/nova/QrShopMakerPage";

/** QR Shop Maker: QR catalog for every shop type (restaurant menu, grocery,
 * cloth, furniture, cars, electronics, salon). The older /qr-menu-maker
 * route serves the same page. */
export const Route = createFileRoute("/_authenticated/qr-shop-maker")({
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
  component: QrShopMakerRoute,
});

function QrShopMakerRoute() {
  const { user } = Route.useRouteContext();
  return <QrShopMakerPage userId={user.id} />;
}
