import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileText, Globe } from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { CV_DESIGNS, CV_HEIGHT, CV_WIDTH } from "@/components/templates/CvTemplates";
import { ScaledPreview } from "@/components/templates/ScaledPreview";
import { WEBSITE_DESIGNS, WEBSITE_WIDTH } from "@/components/templates/WebsiteTemplates";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { templateStudioTexts } from "@/i18n/template-studio";
import {
  COLOR_CHOICES,
  CV_TEMPLATES,
  DEFAULT_COLOR,
  WEBSITE_TEMPLATES,
  WORK_SUGGESTIONS,
  loadSelections,
  normalizeColor,
  readableOn,
  resolveBrand,
  saveSelection,
  type BrandForm,
  type TemplateInfo,
} from "@/lib/template-studio";
import { isGuestUserId, shouldPersistForUser } from "@/lib/guest-tools";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/template-studio")({
  validateSearch: (search: Record<string, unknown>): { tab?: "cv" } =>
    search["tab"] === "cv" ? { tab: "cv" } : {},
  head: () => ({
    meta: [
      { title: "Template Studio — NO QUIT AI" },
      {
        name: "description",
        content: "Choose a website or CV design and see your own name and colour on it instantly.",
      },
      { property: "og:title", content: "Template Studio — NO QUIT AI" },
      {
        property: "og:description",
        content:
          "Six website designs and six CV designs that show your own name and colour as you type.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TemplateStudioPage,
});

function Design({
  template,
  form,
  crop,
}: {
  template: TemplateInfo;
  form: BrandForm;
  crop: boolean;
}) {
  const brand = resolveBrand(form, template);
  if (template.kind === "website") {
    const View = WEBSITE_DESIGNS[template.id];
    if (!View) return null;
    return (
      <ScaledPreview width={WEBSITE_WIDTH} brand={brand} {...(crop ? { cropHeight: 760 } : {})}>
        <View brand={brand} />
      </ScaledPreview>
    );
  }
  const View = CV_DESIGNS[template.id];
  if (!View) return null;
  return (
    <ScaledPreview width={CV_WIDTH} cropHeight={CV_HEIGHT} brand={brand}>
      <View brand={brand} />
    </ScaledPreview>
  );
}

function TemplateStudioPage() {
  const { user } = Route.useRouteContext();
  const { tab } = Route.useSearch();
  const { lang } = useLanguage();
  const text = templateStudioTexts(lang);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<BrandForm>({ name: "", work: "", color: DEFAULT_COLOR });
  const [open, setOpen] = useState<TemplateInfo | null>(null);
  // Local highlight so guests (whose choice is never saved) still see
  // which card they picked, per tab kind.
  const [localSelected, setLocalSelected] = useState<Partial<Record<TemplateInfo["kind"], string>>>(
    {},
  );
  const isGuest = isGuestUserId(user.id);
  const touched = useRef(false);

  const queryKey = ["template-selections", user.id];
  const {
    data: selections,
    isError: loadError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey,
    queryFn: () => loadSelections(user.id),
    enabled: shouldPersistForUser(user.id),
  });
  const loadToasted = useRef(false);
  useEffect(() => {
    if (loadError && !loadToasted.current) {
      loadToasted.current = true;
      toast.error(text.loadFailed);
    }
    if (!loadError) loadToasted.current = false;
  }, [loadError, text.loadFailed]);

  // Bring back the details from the person's last saved choice, unless they already started typing.
  useEffect(() => {
    const latest = selections?.[0];
    if (!latest || touched.current) return;
    touched.current = true;
    setForm({
      name: latest.display_name,
      work: latest.work_type,
      color: normalizeColor(latest.color),
    });
  }, [selections]);

  const update = (patch: Partial<BrandForm>) => {
    touched.current = true;
    setForm((current) => ({ ...current, ...patch }));
  };

  const save = useMutation({
    mutationFn: (template: TemplateInfo) => saveSelection(user.id, template, form),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      toast.success(text.saved);
    },
    onError: () => toast.error(text.saveFailed),
  });

  const select = (template: TemplateInfo) => {
    setLocalSelected((current) => ({ ...current, [template.kind]: template.id }));
    setOpen(template);
    // Guests get the preview only; saving needs a real account.
    if (shouldPersistForUser(user.id)) save.mutate(template);
  };

  const kind = tab === "cv" ? "cv" : "website";
  const templates = kind === "cv" ? CV_TEMPLATES : WEBSITE_TEMPLATES;
  const selectedId =
    localSelected[kind] ?? selections?.find((row) => row.kind === kind)?.template_id;
  const tabClass = (active: boolean) =>
    cn(
      "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <CommunityShell userId={user.id} title={text.title} subtitle={text.subtitle}>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-display text-base font-semibold">{text.formTitle}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tpl-name">{text.nameLabel}</Label>
            <Input
              id="tpl-name"
              maxLength={80}
              placeholder={text.namePlaceholder}
              value={form.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tpl-work">{text.workLabel}</Label>
            <Input
              id="tpl-work"
              maxLength={80}
              list="tpl-work-list"
              placeholder={text.workPlaceholder}
              value={form.work}
              onChange={(e) => update({ work: e.target.value })}
            />
            <datalist id="tpl-work-list">
              {WORK_SUGGESTIONS.map((work) => (
                <option key={work} value={work} />
              ))}
            </datalist>
          </div>
        </div>
        <fieldset className="mt-4">
          <legend className="text-sm font-medium">{text.colorLabel}</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            {COLOR_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                aria-label={choice.name}
                aria-pressed={form.color === choice.value}
                onClick={() => update({ color: choice.value })}
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform",
                  form.color === choice.value
                    ? "scale-110 border-foreground"
                    : "border-transparent",
                )}
                style={{ backgroundColor: choice.value }}
              >
                {form.color === choice.value ? (
                  <Check className="h-4 w-4" style={{ color: readableOn(choice.value) }} />
                ) : null}
              </button>
            ))}
            <input
              type="color"
              aria-label={text.customColor}
              title={text.customColor}
              value={form.color}
              onChange={(e) => update({ color: normalizeColor(e.target.value) })}
              className="h-10 w-12 cursor-pointer rounded-lg border border-border bg-background p-1"
            />
          </div>
        </fieldset>
        <p className="mt-3 text-xs text-muted-foreground">{text.liveHint}</p>
      </section>

      {loadError ? (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/40 bg-card p-4"
          role="alert"
        >
          <p className="text-sm text-destructive">{text.loadFailed}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {text.retry}
          </Button>
        </div>
      ) : null}

      <nav
        className="mt-4 flex gap-1 rounded-2xl border border-border bg-card p-1"
        aria-label={text.title}
      >
        <Link to="/template-studio" search={{}} className={tabClass(kind === "website")}>
          <Globe className="h-4 w-4" /> {text.websites}
        </Link>
        <Link to="/template-studio" search={{ tab: "cv" }} className={tabClass(kind === "cv")}>
          <FileText className="h-4 w-4" /> {text.cvs}
        </Link>
      </nav>

      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {templates.map((template) => {
          const selected = selectedId === template.id;
          return (
            <li
              key={template.id}
              data-testid={`template-${template.kind}-${template.id}`}
              className={cn(
                "overflow-hidden rounded-2xl border bg-card",
                selected ? "border-primary" : "border-border",
              )}
            >
              <Design template={template} form={form} crop />
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-border p-3">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-semibold">{template.name}</h3>
                  {selected ? (
                    <p className="flex items-center gap-1 text-xs text-primary">
                      <Check className="h-3.5 w-3.5" /> {text.selected}
                    </p>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant={selected ? "outline" : "default"}
                  onClick={() => select(template)}
                  aria-label={`${text.select} ${template.name}`}
                >
                  {text.select}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpen(null);
        }}
      >
        <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-4xl flex-col gap-3 p-4">
          <DialogHeader>
            <DialogTitle>
              {open
                ? `${open.name} — ${open.kind === "cv" ? text.cvLabel : text.websiteLabel}`
                : ""}
            </DialogTitle>
            <DialogDescription>
              {isGuest
                ? text.previewGuest
                : save.isPending
                  ? text.previewSaving
                  : save.isError
                    ? text.saveFailed
                    : text.previewNote}
            </DialogDescription>
          </DialogHeader>
          <div
            className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border"
            data-testid="template-large-preview"
          >
            {open ? <Design template={open} form={form} crop={false} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </CommunityShell>
  );
}
