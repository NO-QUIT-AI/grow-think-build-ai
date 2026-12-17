import { useState } from "react";
import { Ban, Flag, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/i18n/LanguageContext";
import { blockReportTexts } from "@/i18n/block-report";
import {
  REPORT_REASONS,
  blockUser,
  reportUser,
  unblockUser,
  type ReportContext,
  type ReportReason,
} from "@/lib/blocks";

type Mode = "menu" | "block" | "report";

/**
 * Safety button + dialogs for one other user. Used in chat header, call
 * screen and profile. `onBlocked` lets the host screen end the call / lock
 * the composer immediately; the server enforces the block regardless.
 */
export function BlockReportMenu({
  meId,
  otherId,
  otherName,
  context,
  blockedByMe,
  onBlocked,
  onUnblocked,
  variant = "ghost",
}: {
  meId: string;
  otherId: string;
  otherName: string;
  context: ReportContext;
  blockedByMe?: boolean;
  onBlocked?: () => void;
  onUnblocked?: () => void;
  variant?: "ghost" | "secondary";
}) {
  const { lang } = useLanguage();
  const x = blockReportTexts(lang);
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(true);

  if (meId === otherId) return null;

  const reasonLabel: Record<ReportReason, string> = {
    harassment: x.reasonHarassment,
    spam: x.reasonSpam,
    sexual: x.reasonSexual,
    threats: x.reasonThreats,
    fake: x.reasonFake,
    other: x.reasonOther,
  };

  async function doBlock() {
    setBusy(true);
    try {
      await blockUser(meId, otherId);
      toast.success(x.blockedDone);
      setMode(null);
      onBlocked?.();
    } catch {
      toast.error(x.failed);
    } finally {
      setBusy(false);
    }
  }

  async function doUnblock() {
    setBusy(true);
    try {
      await unblockUser(meId, otherId);
      toast.success(x.unblockedDone);
      setMode(null);
      onUnblocked?.();
    } catch {
      toast.error(x.failed);
    } finally {
      setBusy(false);
    }
  }

  async function doReport() {
    setBusy(true);
    try {
      await reportUser({ meId, otherId, reason, details, context });
      if (alsoBlock && !blockedByMe) await blockUser(meId, otherId);
      toast.success(x.reportDone);
      setMode(null);
      setDetails("");
      if (alsoBlock && !blockedByMe) onBlocked?.();
    } catch {
      toast.error(x.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant={variant}
        size="icon"
        aria-label={x.safety}
        title={x.safety}
        onClick={() => setMode("menu")}
      >
        <ShieldAlert className="h-4 w-4" />
      </Button>

      <Dialog open={mode !== null} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-sm">
          {mode === "menu" && (
            <>
              <DialogHeader>
                <DialogTitle>{x.safety}</DialogTitle>
                <DialogDescription>{otherName}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                {blockedByMe ? (
                  <Button variant="secondary" disabled={busy} onClick={() => void doUnblock()}>
                    {x.unblock}
                  </Button>
                ) : (
                  <Button variant="destructive" className="gap-2" onClick={() => setMode("block")}>
                    <Ban className="h-4 w-4" /> {x.block}
                  </Button>
                )}
                <Button variant="secondary" className="gap-2" onClick={() => setMode("report")}>
                  <Flag className="h-4 w-4" /> {x.report}
                </Button>
              </div>
            </>
          )}

          {mode === "block" && (
            <>
              <DialogHeader>
                <DialogTitle>{x.blockTitle.replace("{name}", otherName)}</DialogTitle>
                <DialogDescription>{x.blockBody}</DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => setMode(null)}>
                  {x.cancel}
                </Button>
                <Button variant="destructive" disabled={busy} onClick={() => void doBlock()}>
                  {x.blockConfirm}
                </Button>
              </DialogFooter>
            </>
          )}

          {mode === "report" && (
            <>
              <DialogHeader>
                <DialogTitle>{x.reportTitle.replace("{name}", otherName)}</DialogTitle>
                <DialogDescription>{x.reportBody}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-1">
                {REPORT_REASONS.map((r) => (
                  <label
                    key={r}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-secondary"
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      checked={reason === r}
                      onChange={() => setReason(r)}
                    />
                    {reasonLabel[r]}
                  </label>
                ))}
                <Textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder={x.detailsPlaceholder}
                  rows={2}
                  maxLength={1000}
                  className="mt-1 text-sm"
                />
                {!blockedByMe && (
                  <label className="mt-1 flex cursor-pointer items-center gap-2 px-2 text-sm">
                    <input
                      type="checkbox"
                      checked={alsoBlock}
                      onChange={(e) => setAlsoBlock(e.target.checked)}
                    />
                    {x.alsoBlock}
                  </label>
                )}
              </div>
              <DialogFooter className="gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => setMode(null)}>
                  {x.cancel}
                </Button>
                <Button disabled={busy} onClick={() => void doReport()}>
                  {x.reportSend}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
