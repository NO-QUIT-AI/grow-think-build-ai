import { useEffect, useMemo, useRef, useState } from "react";
import { GUEST_USER_ID, isGuestUserId } from "@/lib/guest-tools";
import { takeVoicePrefill } from "@/lib/voice-command";
import { showRewardAd } from "@/components/ads/RewardAd";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Eye,
  FileDown,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { CommunityShell } from "@/components/community/CommunityShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  ACCENTS,
  compressPhoto,
  cvFileName,
  deleteCv,
  downloadCvHtml,
  downloadCvPdf,
  emptyCv,
  isCvDraftExpired,
  listCvs,
  normalizeCv,
  polishCv,
  renderCvHtml,
  saveCv,
  shouldUseCloudCv,
  type CvData,
  type CvRecord,
} from "@/lib/cv";

export const Route = createFileRoute("/_authenticated/cv")({
  head: () => ({
    meta: [
      { title: "CV Maker — NO QUIT AI" },
      {
        name: "description",
        content:
          "NO QUIT AI CV Maker: fill in your details, add a photo, polish with AI and download a professional CV PDF in one tap.",
      },
      { property: "og:title", content: "CV Maker — NO QUIT AI" },
      {
        property: "og:description",
        content: "Build, update and download a professional CV as PDF with your photo in one tap.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CvPage,
});

function CvPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </main>
    );
  }
  // Guests can build + download a CV; saving/AI polish need an account.
  return <CvBuilder userId={user?.id ?? GUEST_USER_ID} />;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{label}</span>
      <Input
        value={value}
        placeholder={placeholder}
        type={type}
        inputMode={
          type === "email" ? "email" : type === "tel" ? "tel" : type === "url" ? "url" : undefined
        }
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-xl text-sm"
      />
    </label>
  );
}

const draftKey = (userId: string) => `nqai_cv_draft_${userId}`;

type LoadedDraft = { data: CvData; savedAt: number | null; fromGuest: boolean };

function loadDraft(userId: string): LoadedDraft | null {
  // A guest who then logs in keeps the CV they were building.
  const keys = isGuestUserId(userId)
    ? [draftKey(userId)]
    : [draftKey(userId), draftKey(GUEST_USER_ID)];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { data?: unknown; savedAt?: unknown };
      if (!parsed.data) continue;
      if (isCvDraftExpired(parsed.savedAt)) {
        localStorage.removeItem(key);
        continue;
      }
      return {
        data: normalizeCv(parsed.data),
        savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : null,
        fromGuest: key === draftKey(GUEST_USER_ID) && !isGuestUserId(userId),
      };
    } catch {
      /* unreadable draft: try the next key */
    }
  }
  return null;
}

function CvBuilder({ userId }: { userId: string }) {
  const { lang, t } = useLanguage();
  const [saved, setSaved] = useState<CvRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Restore the on-device draft: a refresh/navigation used to wipe a
  // guest's whole CV (guests cannot save to the cloud).
  const [initialDraft] = useState<LoadedDraft | null>(() => loadDraft(userId));
  const [data, setData] = useState<CvData>(() => {
    const base = initialDraft?.data ?? emptyCv();
    // Bol Kar Kaam Karo: spoken name/role/phone fill only empty fields,
    // so an existing draft is never overwritten by a voice command.
    if (typeof window === "undefined") return base;
    const prefill = takeVoicePrefill("cv");
    if (!prefill) return base;
    return {
      ...base,
      name: base.name || prefill.personName || "",
      role: base.role || prefill.role || "",
      phone: base.phone || prefill.phone || "",
    };
  });
  const [busy, setBusy] = useState<"save" | "ai" | "photo" | "pdf" | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const touchedRef = useRef(initialDraft !== null);
  const editedRef = useRef(false);
  const draftSavedAtRef = useRef<number | null>(initialDraft?.savedAt ?? null);
  const savedSnapshotRef = useRef<string | null>(null);

  // Guest draft migrated into this account (autosave below writes the
  // user-keyed copy): remove the guest copy so it cannot resurface stale.
  useEffect(() => {
    if (!isGuestUserId(userId)) {
      try {
        localStorage.removeItem(draftKey(GUEST_USER_ID));
      } catch {
        /* ignore */
      }
    }
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedAt = Date.now();
        localStorage.setItem(draftKey(userId), JSON.stringify({ data, savedAt }));
        if (editedRef.current) draftSavedAtRef.current = savedAt;
      } catch {
        /* storage full/blocked: cloud save + download still work */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [data, userId]);

  const isDirty = () =>
    touchedRef.current &&
    JSON.stringify(data) !== savedSnapshotRef.current &&
    JSON.stringify(data) !== JSON.stringify(emptyCv());

  const confirmDiscard = () =>
    !isDirty() || window.confirm("Unsaved changes hain — woh khatam ho jayenge. Aage badhein?");

  useEffect(() => {
    if (isGuestUserId(userId)) return;
    let cancelled = false;
    void listCvs(userId)
      .then((rows) => {
        if (cancelled) return;
        setSaved(rows);
        // Never overwrite typing that happened while loading, and never
        // let a stale local draft block a newer cloud CV.
        if (
          rows[0] &&
          !editedRef.current &&
          (!touchedRef.current || shouldUseCloudCv(draftSavedAtRef.current, rows[0].updated_at))
        ) {
          setActiveId(rows[0].id);
          setData(rows[0].data);
          savedSnapshotRef.current = JSON.stringify(rows[0].data);
          touchedRef.current = false;
        }
      })
      .catch(() => {
        if (!cancelled)
          toast.error("Saved CVs load nahi hue — internet check kar ke page dobara kholein");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const html = useMemo(() => renderCvHtml(data), [data]);

  function set<K extends keyof CvData>(key: K, value: CvData[K]) {
    touchedRef.current = true;
    editedRef.current = true;
    setData((prev) => ({ ...prev, [key]: value }));
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error("Sirf image file chunein");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      toast.error("Photo 30MB se choti honi chahiye");
      return;
    }
    setBusy("photo");
    try {
      set("photo", await compressPhoto(file));
      toast.success("Photo added to CV");
    } catch {
      toast.error("Couldn't add photo");
    } finally {
      setBusy(null);
    }
  }

  async function handleSave() {
    if (isGuestUserId(userId)) {
      toast.error("Save karne ke liye login karo — download guest mein bhi ho jata hai");
      return;
    }
    if (!data.name.trim()) {
      toast.error("Pehle apna naam likhein");
      return;
    }
    setBusy("save");
    try {
      const id = await saveCv(userId, activeId, data);
      savedSnapshotRef.current = JSON.stringify(data);
      draftSavedAtRef.current = Date.now();
      try {
        localStorage.removeItem(draftKey(GUEST_USER_ID));
      } catch {
        /* ignore */
      }
      setActiveId(id);
      setSaved(await listCvs(userId));
      toast.success("CV saved — you can update it anytime");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save");
    } finally {
      setBusy(null);
    }
  }

  async function handlePolish() {
    if (isGuestUserId(userId)) {
      toast.error("AI polish ke liye login karo");
      return;
    }
    setBusy("ai");
    try {
      const result = await polishCv(data, lang);
      touchedRef.current = true;
      editedRef.current = true;
      setData((prev) => ({
        ...prev,
        summary: result.summary || prev.summary,
        experience:
          result.experience && result.experience.length
            ? result.experience.map((row, index) => ({
                role: row.role || prev.experience[index]?.role || "",
                company: row.company || prev.experience[index]?.company || "",
                period: row.period || prev.experience[index]?.period || "",
                points: row.points || prev.experience[index]?.points || "",
              }))
            : prev.experience,
      }));
      toast.success("AI ne CV behtar kar diya — Save karna na bhoolein");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No response from AI");
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Ye saved CV delete kar dein?")) return;
    try {
      await deleteCv(id);
      const rows = await listCvs(userId);
      setSaved(rows);
      if (activeId === id) {
        setActiveId(rows[0]?.id ?? null);
        setData(rows[0]?.data ?? emptyCv());
        savedSnapshotRef.current = rows[0] ? JSON.stringify(rows[0].data) : null;
        touchedRef.current = false;
      }
      toast.success("CV delete ho gaya");
    } catch {
      toast.error("CV delete nahi hua — dobara try karein");
    }
  }

  return (
    <CommunityShell userId={userId} title={t("cvMaker")} subtitle={t("cvSubtitle")}>
      <div className="flex flex-col gap-3">
        {/* Saved CVs */}
        <div className="panel flex flex-wrap items-center gap-2 p-2">
          {saved.map((item) => (
            <span
              key={item.id}
              className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs ${
                item.id === activeId
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border bg-secondary text-muted-foreground"
              }`}
            >
              <button
                onClick={() => {
                  if (item.id === activeId || !confirmDiscard()) return;
                  setActiveId(item.id);
                  setData(item.data);
                  savedSnapshotRef.current = JSON.stringify(item.data);
                  touchedRef.current = false;
                }}
              >
                {item.title.slice(0, 24)}
              </button>
              <button aria-label="Delete CV" onClick={() => void handleDelete(item.id)}>
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1 rounded-full text-xs"
            onClick={() => {
              if (!confirmDiscard()) return;
              setActiveId(null);
              setData(emptyCv());
              savedSnapshotRef.current = null;
              touchedRef.current = false;
            }}
          >
            <Plus className="h-3.5 w-3.5" /> {t("newCv")}
          </Button>
        </div>

        {/* Photo + basics */}
        <div className="panel space-y-3 p-3">
          <div className="flex items-center gap-3">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-border bg-secondary">
              {data.photo ? (
                <img src={data.photo} alt="CV photo" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                  <FileText className="h-6 w-6" />
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  void pickPhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 rounded-xl text-xs"
                disabled={busy === "photo"}
                onClick={() => photoInput.current?.click()}
              >
                {busy === "photo" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {t("addPhoto")}
              </Button>
              {data.photo && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-[11px]"
                  onClick={() => set("photo", "")}
                >
                  <X className="h-3 w-3" /> {t("removePhoto")}
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Field
              label={t("fullName")}
              autoComplete="name"
              value={data.name}
              onChange={(v) => set("name", v)}
              placeholder="Ali Ahmad"
            />
            <Field
              label={t("roleTitle")}
              value={data.role}
              onChange={(v) => set("role", v)}
              placeholder="Graphic Designer"
            />
            <Field
              label="Email"
              type="email"
              autoComplete="email"
              value={data.email}
              onChange={(v) => set("email", v)}
              placeholder="ali@gmail.com"
            />
            <Field
              label={t("phone")}
              type="tel"
              autoComplete="tel"
              value={data.phone}
              onChange={(v) => set("phone", v)}
              placeholder="+92 300 1234567"
            />
            <Field
              label={t("city")}
              value={data.location}
              onChange={(v) => set("location", v)}
              placeholder="Lahore, Pakistan"
            />
            <Field
              label={t("portfolioLink")}
              type="url"
              value={data.links}
              onChange={(v) => set("links", v)}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">{t("color")}</span>
            {ACCENTS.map((color) => (
              <button
                key={color}
                aria-label={`Accent ${color}`}
                onClick={() => set("accent", color)}
                className={`h-6 w-6 rounded-full border-2 ${
                  data.accent === color ? "border-primary" : "border-transparent"
                }`}
                style={{ background: color }}
              />
            ))}
          </div>
        </div>

        {/* Summary */}
        <div className="panel space-y-2 p-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            {t("profileSummary")}
          </span>
          <Textarea
            value={data.summary}
            onChange={(event) => set("summary", event.target.value)}
            placeholder={t("summaryPlaceholder")}
            className="min-h-20 rounded-xl text-sm"
          />
        </div>

        {/* Experience */}
        <div className="panel space-y-3 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{t("experience")}</span>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1 rounded-xl text-xs"
              onClick={() =>
                set("experience", [
                  ...data.experience,
                  { role: "", company: "", period: "", points: "" },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" /> {t("add")}
            </Button>
          </div>
          {data.experience.map((item, index) => (
            <div key={index} className="space-y-2 rounded-xl border border-border p-2">
              <div className="grid gap-2 sm:grid-cols-3">
                <Field
                  label={t("role")}
                  value={item.role}
                  onChange={(v) =>
                    set(
                      "experience",
                      data.experience.map((row, i) => (i === index ? { ...row, role: v } : row)),
                    )
                  }
                />
                <Field
                  label={t("company")}
                  value={item.company}
                  onChange={(v) =>
                    set(
                      "experience",
                      data.experience.map((row, i) => (i === index ? { ...row, company: v } : row)),
                    )
                  }
                />
                <Field
                  label={t("period")}
                  value={item.period}
                  onChange={(v) =>
                    set(
                      "experience",
                      data.experience.map((row, i) => (i === index ? { ...row, period: v } : row)),
                    )
                  }
                  placeholder="2022 — Present"
                />
              </div>
              <Textarea
                value={item.points}
                placeholder={t("workPoints")}
                onChange={(event) =>
                  set(
                    "experience",
                    data.experience.map((row, i) =>
                      i === index ? { ...row, points: event.target.value } : row,
                    ),
                  )
                }
                className="min-h-20 rounded-xl text-sm"
              />
              {data.experience.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-[11px] text-muted-foreground"
                  onClick={() =>
                    set(
                      "experience",
                      data.experience.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 className="h-3 w-3" /> {t("remove")}
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Education */}
        <div className="panel space-y-3 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{t("education")}</span>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1 rounded-xl text-xs"
              onClick={() =>
                set("education", [...data.education, { degree: "", school: "", period: "" }])
              }
            >
              <Plus className="h-3.5 w-3.5" /> {t("add")}
            </Button>
          </div>
          {data.education.map((item, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-border p-2 sm:grid-cols-3"
            >
              <Field
                label={t("degree")}
                value={item.degree}
                onChange={(v) =>
                  set(
                    "education",
                    data.education.map((row, i) => (i === index ? { ...row, degree: v } : row)),
                  )
                }
              />
              <Field
                label={t("school")}
                value={item.school}
                onChange={(v) =>
                  set(
                    "education",
                    data.education.map((row, i) => (i === index ? { ...row, school: v } : row)),
                  )
                }
              />
              <Field
                label={t("period")}
                value={item.period}
                onChange={(v) =>
                  set(
                    "education",
                    data.education.map((row, i) => (i === index ? { ...row, period: v } : row)),
                  )
                }
              />
              {data.education.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-[11px] text-muted-foreground"
                  onClick={() =>
                    set(
                      "education",
                      data.education.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 className="h-3 w-3" /> {t("remove")}
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Skills */}
        <div className="panel grid gap-2 p-3 sm:grid-cols-2">
          <Field
            label={t("skillsLabel")}
            value={data.skills}
            onChange={(v) => set("skills", v)}
            placeholder="Photoshop, Illustrator, Branding"
          />
          <Field
            label={t("languagesLabel")}
            value={data.languages}
            onChange={(v) => set("languages", v)}
            placeholder="Urdu, English"
          />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="btn-green h-10 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
            disabled={busy === "pdf"}
            onClick={() => {
              if (!data.name.trim()) {
                toast.error("Pehle apna naam likhein");
                return;
              }
              setBusy("pdf");
              void downloadCvPdf(data)
                .then(() => showRewardAd())
                .catch(() => toast.error("Couldn't create PDF"))
                .finally(() => setBusy(null));
            }}
          >
            <FileDown className="h-4 w-4" /> {t("downloadPdf")}
          </Button>
          <Button
            size="sm"
            className="h-10 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
            disabled={busy === "save"}
            onClick={() => void handleSave()}
          >
            {busy === "save" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {t("save")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 flex-1 gap-1.5 rounded-xl border-primary/40 text-xs sm:flex-none"
            disabled={busy === "ai"}
            onClick={() => void handlePolish()}
          >
            {busy === "ai" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {t("improveWithAi")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 flex-1 gap-1.5 rounded-xl border-primary/40 text-xs sm:flex-none"
            onClick={() => setShowPreview((prev) => !prev)}
          >
            <Eye className="h-4 w-4" /> {showPreview ? t("closePreview") : t("preview")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-10 flex-1 gap-1.5 rounded-xl text-xs sm:flex-none"
            onClick={() => {
              if (!data.name.trim()) {
                toast.error("Pehle apna naam likhein");
                return;
              }
              downloadCvHtml(data);
            }}
          >
            <FileText className="h-4 w-4" /> HTML
          </Button>
        </div>

        {showPreview && (
          <div className="panel overflow-hidden p-1">
            <iframe
              title={cvFileName(data)}
              srcDoc={html}
              sandbox=""
              className="h-[70vh] w-full rounded-xl bg-white"
            />
          </div>
        )}

        <p className="px-1 text-[11px] text-muted-foreground">{t("cvTip")}</p>
      </div>
    </CommunityShell>
  );
}
