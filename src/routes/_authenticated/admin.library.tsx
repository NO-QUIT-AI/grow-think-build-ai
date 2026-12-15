import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, LayoutTemplate, Loader2 } from "lucide-react";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { getWebsiteLibraryFn, getWebsiteLibraryPreviewFn } from "@/lib/website-library.functions";

export const Route = createFileRoute("/_authenticated/admin/library")({
  head: () => ({
    meta: [
      { title: "Website Library — NO QUIT AI" },
      { name: "description", content: "Owner-only library of website structures built in NO QUIT AI, with types, sections and previews." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Website Library — NO QUIT AI" },
      { property: "og:description", content: "Owner-only library of website structures built in NO QUIT AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LibraryPage,
});

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function LibraryPage() {
  const { user } = useAuth();
  const load = useServerFn(getWebsiteLibraryFn);
  const loadPreview = useServerFn(getWebsiteLibraryPreviewFn);
  const [openId, setOpenId] = useState<string | null>(null);
  const library = useQuery({ queryKey: ["website-library", user?.id], queryFn: () => load(), enabled: Boolean(user) });
  const preview = useQuery({ queryKey: ["website-library-preview", openId], queryFn: () => loadPreview({ data: { id: openId ?? "" } }), enabled: Boolean(openId) });
  if (!user) return null;
  const data = library.data;
  const top = data?.allowed ? data.byType[0] : undefined;

  return (
    <CommunityShell userId={user.id} title="Website Library" subtitle="Owner only">
      {library.isPending ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : library.isError ? (
        <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">The library could not be loaded. Try again.</section>
      ) : !data?.allowed ? (
        <section className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">This page is only for the app owner.</section>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Websites built", value: data.total },
              { label: "Most built type", value: top ? `${titleCase(top.type)} (${top.count})` : "—" },
              { label: "Reusable structures", value: data.reusable },
              { label: "Made from library", value: data.madeFromLibrary },
            ].map(card => (
              <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
                <div className="text-xs text-muted-foreground">{card.label}</div>
                <div className="mt-1 truncate font-display text-xl font-semibold" data-testid={`stat-${card.label}`}>{card.value}</div>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 font-semibold">Websites by type</h2>
            {data.byType.length === 0 && <p className="text-sm text-muted-foreground">No websites yet.</p>}
            <div className="space-y-2">
              {data.byType.map(row => (
                <div key={row.type} className="grid grid-cols-[6rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
                  <span>{titleCase(row.type)}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (row.count / Math.max(1, data.total)) * 100)}%` }} /></div>
                  <span className="text-right tabular-nums text-muted-foreground">{row.count}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-1 flex items-center gap-2 font-semibold"><LayoutTemplate className="h-4 w-4 text-primary" /> Saved structures</h2>
            <p className="mb-3 text-xs text-muted-foreground">Only the layout is kept. Names, phone numbers, addresses, photos, prices and written text are removed before saving, so previews show sample words. Showing the newest {data.items.length}.</p>
            <div className="space-y-2">
              {data.items.map(item => (
                <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border p-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {titleCase(item.site_type)} · {new Date(item.created_at).toLocaleDateString()}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {item.origin === "user_design" ? "From a user's design picture · " : item.origin === "maker" ? "Website Maker · " : ""}{item.fromLibrary ? "Made from library" : item.reusable ? `Reusable · used ${item.times_used}×` : `Not reused: ${item.skip_reason ?? "—"}`}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{item.sections.length ? item.sections.join(" · ") : "No tagged sections"}</div>
                  </div>
                  <Button size="sm" variant="outline" className="shrink-0 gap-1" onClick={() => setOpenId(item.id)}><Eye className="h-3.5 w-3.5" /> Preview</Button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <Dialog open={Boolean(openId)} onOpenChange={open => { if (!open) setOpenId(null); }}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Structure preview</DialogTitle>
            <DialogDescription>Sample words stand in for the removed content.</DialogDescription>
          </DialogHeader>
          {preview.isPending ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : preview.data?.html ? (
            <iframe title="Structure preview" sandbox="allow-scripts" srcDoc={preview.data.html} className="h-[70vh] w-full rounded-xl border border-border bg-white" />
          ) : <p className="text-sm text-muted-foreground">Preview not available.</p>}
        </DialogContent>
      </Dialog>
    </CommunityShell>
  );
}
