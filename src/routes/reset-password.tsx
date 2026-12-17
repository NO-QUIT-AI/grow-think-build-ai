import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import logoAsset from "@/assets/logo.jpg.asset.json";
import { useLanguage } from "@/i18n/LanguageContext";
import { homeAuthTexts } from "@/i18n/home-auth";
import { classifyAuthError } from "@/lib/auth-errors";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — NO QUIT AI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const tx = homeAuthTexts(lang);
  const [state, setState] = useState<"checking" | "ready" | "expired">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Recovery link lands here with session in URL hash (implicit) or ?code= (PKCE).
    // supabase-js detectSessionInUrl (default) parses hash; exchange code if present.
    let done = false;
    const finish = (ok: boolean) => { if (!done) { done = true; setState(ok ? "ready" : "expired"); } };
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) finish(true);
    });
    (async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        finish(!error);
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) finish(true);
      else setTimeout(() => finish(false), 2500); // give hash parsing a moment
    })();
    return () => sub.subscription.unsubscribe();
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 6) { toast.error(tx.authWeakPassword); return; }
    if (password !== confirm) { toast.error(tx.authPasswordMismatch); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success(tx.authPasswordChanged, { duration: 8000 });
      navigate({ to: "/" });
    } catch (error) {
      const kind = classifyAuthError(error instanceof Error ? error.message : "");
      toast.error(kind === "expiredLink" ? tx.authLinkExpired
        : kind === "weakPassword" ? tx.authWeakPassword
        : kind === "rateLimited" ? tx.authRateLimited
        : error instanceof Error ? error.message : tx.authLinkExpired, { duration: 9000 });
      if (kind === "expiredLink") setState("expired");
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="panel w-full max-w-md p-7">
        <div className="mb-6 flex items-center gap-3">
          <img src={logoAsset.url} alt="NO QUIT AI logo" className="h-11 w-11 rounded-2xl border border-border object-cover" />
          <h1 className="text-xl font-semibold">{tx.authForgotTitle}</h1>
        </div>
        {state === "checking" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {tx.authCheckingLink}
          </p>
        )}
        {state === "expired" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{tx.authLinkExpired}</p>
            <Button className="w-full" onClick={() => navigate({ to: "/auth" })}>{tx.authForgot}</Button>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">{tx.authNewPassword}</Label>
              <div className="relative">
                <Input id="new-password" type={show ? "text" : "password"} required minLength={6}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••" className="pr-11" autoComplete="new-password" />
                <button type="button" onClick={() => setShow((v) => !v)}
                  aria-label={show ? tx.authHidePassword : tx.authShowPassword}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">{tx.authConfirmPassword}</Label>
              <Input id="confirm-password" type={show ? "text" : "password"} required minLength={6}
                value={confirm} onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••" autoComplete="new-password" />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{tx.authSetPassword}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
