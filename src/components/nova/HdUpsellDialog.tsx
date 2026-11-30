import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { partnerUrl, type HdPartner } from "@/lib/hd-upsell";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; images: string[]; story: unknown; reason: string };

export function HdUpsellDialog({ open, onOpenChange, images, story, reason }: Props) {
  function go(partner: HdPartner) {
    // Open tab synchronously (popup blockers), log the click in background.
    window.open(partnerUrl(partner, images, story), "_blank", "noopener,noreferrer");
    void (async () => {
      const { data } = await supabase.auth.getSession();
      await supabase.from("hd_redirect_clicks").insert({ partner, reason, user_id: data.session?.user.id ?? null });
    })();
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Real HD 1 Hour Video ke liye Pro Platform</DialogTitle>
          <DialogDescription>
            The free preview is up to 15 seconds. For a 1-hour real HD (1080p) video, continue on our partner platform, where you can pay and download your video yourself. We'll send your storyboard and images there automatically.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button className="btn-green" onClick={() => go("creatomate")}>Continue to HD Platform</Button>
          <Button variant="outline" onClick={() => go("capcut")}>Open in CapCut</Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
