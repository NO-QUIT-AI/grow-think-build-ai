import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { History, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/i18n/LanguageContext";
import { versionHistoryTexts } from "@/i18n/version-history";
import { formatVersionDate } from "@/lib/version-history";
import { listBuildVersions, restoreBuildVersion } from "@/lib/project-build.functions";

type VersionMeta = { id: string; savedAt: string | null; size: number };

/** "Purani Version Wapas Lao" — one-tap restore, current version saved first. */
export function BuildVersions({ memoryId, disabled, onRestored }: {
  memoryId: string; disabled?: boolean; onRestored?: (html: string) => void;
}) {
  const { lang } = useLanguage();
  const tx = versionHistoryTexts(lang);
  const list = useServerFn(listBuildVersions), restore = useServerFn(restoreBuildVersion);
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<VersionMeta[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function openList() {
    setOpen(true); setVersions(null);
    try {
      const result = await list({ data: { memoryId } });
      setVersions(result.versions);
    } catch { setVersions([]); toast.error(tx.failed); }
  }

  async function doRestore(versionId: string) {
    setBusyId(versionId);
    try {
      const result = await restore({ data: { memoryId, versionId } });
      setVersions(result.versions);
      onRestored?.(result.html);
      toast.success(tx.restored);
    } catch { toast.error(tx.failed); }
    finally { setBusyId(null); }
  }

  return <>
    <Button variant="outline" size="sm" className="h-7 shrink-0 gap-1 text-xs" disabled={disabled} title={disabled ? tx.hint : tx.button} onClick={() => void openList()}><History className="h-3.5 w-3.5" />{tx.button}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[96vw] max-w-md">
        <DialogHeader>
          <DialogTitle>{tx.title}</DialogTitle>
          <DialogDescription>{tx.hint}</DialogDescription>
        </DialogHeader>
        {versions === null
          ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />…</p>
          : versions.length === 0
            ? <p className="text-sm text-muted-foreground">{tx.empty}</p>
            : <ul className="max-h-[55dvh] space-y-2 overflow-auto">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium">{formatVersionDate(v.savedAt, lang) ?? tx.olderVersion}</p>
                      <p className="text-xs text-muted-foreground">{tx.currentSafe}</p>
                    </div>
                    <Button size="sm" disabled={busyId !== null} onClick={() => void doRestore(v.id)}>
                      {busyId === v.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw />}
                      {busyId === v.id ? tx.restoring : tx.restore}
                    </Button>
                  </li>
                ))}
              </ul>}
        <Button variant="outline" onClick={() => setOpen(false)}>{tx.close}</Button>
      </DialogContent>
    </Dialog>
  </>;
}
