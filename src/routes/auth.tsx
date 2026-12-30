import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import logoAsset from "@/assets/logo.jpg.asset.json";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/i18n/LanguageContext";
import { homeAuthTexts } from "@/i18n/home-auth";
import { LanguageSelector } from "@/components/LanguageSelector";
import {
  authBrowserKind,
  chromeIntentUrl,
  googleSignInBlocked,
  type AuthBrowserKind,
} from "@/lib/in-app-browser";
import { classifyAuthError, isValidEmail, resetRedirectUrl } from "@/lib/auth-errors";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in to NO QUIT AI" },
      {
        name: "description",
        content:
          "Sign in to NO QUIT AI and build websites, app blueprints and domain names from a simple chat.",
      },
      { property: "og:title", content: "Sign in to NO QUIT AI" },
      {
        property: "og:description",
        content: "Access your NO QUIT AI workspace: builds, Studio and domain names.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const tx = homeAuthTexts(lang);
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [browserKind, setBrowserKind] = useState<AuthBrowserKind>("browser");

  useEffect(() => {
    let cancelled = false;
    // Our own Capacitor app is a WebView too, but it is not WhatsApp/Instagram:
    // ask the native bridge first so the app never gets the in-app warning.
    import("@capacitor/core")
      .then(({ Capacitor }) => {
        if (!cancelled) {
          setBrowserKind(authBrowserKind(navigator.userAgent, Capacitor.isNativePlatform()));
        }
      })
      .catch(() => {
        if (!cancelled) setBrowserKind(authBrowserKind(navigator.userAgent, false));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function openInBrowser() {
    const url = "https://noquitai.com/auth";
    if (/Android/i.test(navigator.userAgent)) window.location.href = chromeIntentUrl(url);
    else window.open(url, "_blank");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText("https://noquitai.com/auth");
      toast.success(tx.authLinkCopied);
    } catch {
      toast.error(tx.authCopyFailed);
    }
  }

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [user, loading, navigate]);


  function friendly(error: unknown): string {
    const msg = error instanceof Error ? error.message : "";
    switch (classifyAuthError(msg)) {
      // In a WebView "press Continue with Google" is a dead end — point to
      // setting a password instead (the loop in the 2026-12-30 screenshot).
      case "wrongCredentials":
        return googleSignInBlocked(browserKind)
          ? tx.authWrongCredentialsNoGoogle
          : tx.authWrongCredentials;
      case "notConfirmed": return tx.authConfirmFirst;
      case "alreadyRegistered":
        return googleSignInBlocked(browserKind)
          ? tx.authAlreadyRegisteredNoGoogle
          : tx.authAlreadyRegistered;
      case "rateLimited": return tx.authRateLimited;
      case "weakPassword": return tx.authWeakPassword;
      case "invalidEmail": return tx.authInvalidEmail;
      case "expiredLink": return tx.authLinkExpired;
      case "network": return tx.authNetwork;
      default: return msg || t("requestFailed");
    }
  }

  async function onForgot(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidEmail(email)) { toast.error(tx.authInvalidEmail); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: resetRedirectUrl(window.location.origin),
      });
      if (error) throw error;
      // Always same message (no account enumeration)
      toast.success(tx.authResetSent, { duration: 12000 });
      setMode("signin");
    } catch (error) {
      toast.error(friendly(error), { duration: 9000 });
    } finally { setBusy(false); }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: name || email.split("@")[0] },
          },
        });
        if (error) {
          if (/already registered|already exists/i.test(error.message)) {
            // Email pehle se hai: seedha login try karo
            const res = await supabase.auth.signInWithPassword({ email, password });
            if (!res.error) {
              navigate({ to: "/" });
              return;
            }
            setMode("signin");
            throw new Error(tx.authAlreadyRegistered);
          }
          throw error;
        }
        if (!data.session) {
          toast.success(tx.authConfirmSent, { duration: 10000 });
          setNeedsConfirm(true);
          setMode("signin");
          return;
        }
         toast.success(t("signup"));
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (/not confirmed/i.test(error.message)) {
            setNeedsConfirm(true);
            throw new Error(tx.authConfirmFirst);
          }
          if (/invalid login credentials/i.test(error.message)) {
            throw new Error(tx.authWrongCredentials);
          }
          throw error;
        }
      }
      navigate({ to: "/" });
    } catch (error) {
       toast.error(friendly(error), { duration: 9000 });
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!email) {
      toast.error(tx.authEnterEmail);
      return;
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) toast.error(error.message);
    else toast.success(tx.authConfirmResent);
  }

  async function google() {
    if (googleSignInBlocked(browserKind)) {
      toast.error(browserKind === "native-app" ? tx.authNativeGoogle : tx.authGoogleBlocked, {
        duration: 9000,
      });
      return;
    }
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error(`${tx.authGoogleFailed}: ${result.error.message}`, { duration: 9000 });
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="panel w-full max-w-md p-7">
        <div className="mb-6 flex items-center gap-3">
          <img
            src={logoAsset.url}
            alt="NO QUIT AI logo"
            className="h-11 w-11 rounded-2xl border border-border object-cover"
          />
          <div className="flex-1">
            <h1 className="text-xl font-semibold">NO QUIT AI</h1>
            <p className="text-xs text-muted-foreground">{t("studio")}</p>
          </div>
          <LanguageSelector />
        </div>

        <Button type="button" size="lg" variant="outline" className="mb-3 w-full" onClick={() => navigate({ to: "/passport-photo" })}>
          {tx.guest}
        </Button>
        <p className="mb-4 text-center text-xs text-muted-foreground">{tx.guestNote}</p>

        <Button type="button" size="lg" className="w-full" onClick={google}>
          {t("auth_google")}
        </Button>
        {browserKind === "in-app" ? (
          <div role="alert" className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-foreground">
            <p className="font-medium">{tx.authInApp}</p>
            <p className="mt-1 text-muted-foreground">
              {tx.authGoogleNoAllow}
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" size="sm" onClick={openInBrowser}>{tx.authOpenChrome}</Button>
              <Button type="button" size="sm" variant="outline" onClick={copyLink}>{tx.authCopyLink}</Button>
            </div>
          </div>
        ) : browserKind === "native-app" ? (
          <div role="alert" className="mt-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-xs text-foreground">
            <p className="text-muted-foreground">{tx.authNativeGoogle}</p>
            <div className="mt-3 flex gap-2">
              <Button type="button" size="sm" onClick={() => setMode("forgot")}>{tx.authForgot}</Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {tx.authEasiest}
          </p>
        )}

        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> {t("auth_or")}{" "}
          <span className="h-px flex-1 bg-border" />
        </div>

        {mode === "forgot" ? (
          <form onSubmit={onForgot} className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">{tx.authForgotTitle}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tx.authForgotText}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth_email")}</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" autoComplete="email" inputMode="email" />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{tx.authSendReset}
            </Button>
            <button type="button" className="w-full text-center text-sm font-medium text-primary underline-offset-4 hover:underline" onClick={() => setMode("signin")}>{tx.authBackToLogin}</button>
          </form>
        ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {mode === "signup" && (
            <div className="space-y-2">
              <Label htmlFor="name">{t("auth_name")}</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tx.authYourName} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">{t("auth_email")}</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com" autoComplete="email" inputMode="email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("auth_password")}</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pr-11" autoComplete={mode === "signup" ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? tx.authHidePassword : tx.authShowPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "signin" ? t("login") : t("signup")}
          </Button>
        </form>
        )}

        {mode === "signin" && (
          <p className="mt-3 text-center">
            <button type="button" className="text-sm font-medium text-primary underline-offset-4 hover:underline" onClick={() => setMode("forgot")}>{tx.authForgot}</button>
          </p>
        )}

        {needsConfirm && mode !== "forgot" && (
          <div className="mt-4 rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {tx.authConfirmNeeded}{" "}
            <button type="button" onClick={resendConfirmation} className="font-medium text-primary underline-offset-4 hover:underline">
              {tx.authResend}
            </button>
          </div>
        )}


        {mode !== "forgot" && (<p className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "signin" ? t("auth_needAccount") : t("auth_haveAccount")}{" "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? t("signup") : t("login")}
          </button>
        </p>)}
      </div>
    </main>
  );
}
