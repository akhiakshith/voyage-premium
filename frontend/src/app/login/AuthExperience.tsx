"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import styles from "./auth.module.css";

type Mode = "signin" | "signup" | "forgot" | "reset";

/** Turn Supabase and network errors into something a traveller can act on. */
function friendlyAuthError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  const message = error instanceof Error ? error.message : "";
  const lower = message.toLowerCase();
  if (!message) return fallback;
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "We couldn't reach the sign-in service. Check your connection and try again.";
  }
  if (lower.includes("invalid login credentials")) return "That email and password don't match an account. Check them, or reset your password.";
  if (lower.includes("email not confirmed")) return "Please confirm your email first. Open the link we sent you, then sign in.";
  if (lower.includes("user already registered")) return "An account with this email already exists. Sign in instead, or reset your password.";
  if (lower.includes("password should be")) return "Choose a stronger password: at least 8 characters.";
  if (lower.includes("rate limit") || lower.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (lower.includes("provider is not enabled")) return "Google sign-in isn't switched on for this project yet. Use email for now.";
  return message;
}

export default function AuthExperience({
  modal = false,
  onClose,
  initialMode = "signin",
  initialFeedback = "",
}: {
  modal?: boolean;
  onClose?: () => void;
  initialMode?: Mode;
  initialFeedback?: string;
}) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, setFeedback] = useState(initialFeedback);
  const [loading, setLoading] = useState(false);

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setFeedback("");
    setPassword("");
    setShowPassword(false);
  }

  // Where to land after signing in. From the modal: stay on the current page
  // (e.g. a plan being saved). From /login: a safe ?next= path, else Home.
  function returnPath(): string {
    if (modal) return window.location.pathname + window.location.search;
    const next = new URLSearchParams(window.location.search).get("next") ?? "/";
    return next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  function finishAuthentication() {
    if (modal) {
      onClose?.();
      router.refresh();
      return;
    }
    router.replace(returnPath());
    router.refresh();
  }

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose?.();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [modal, onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setFeedback("");

    try {
      const supabase = createClient();

      if (mode === "forgot") {
        const redirectTo = new URL("/auth/callback", window.location.origin);
        redirectTo.searchParams.set("next", "/login?mode=reset");

        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: redirectTo.toString() }
        );

        if (error) throw error;

        setFeedback("Password recovery email sent. Open the link in your email to choose a new password.");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password });

        if (error) throw error;

        setPassword("");
        setMode("signin");
        setFeedback("Your password has been updated. You can now sign in.");
        router.replace("/login");
        router.refresh();
      } else if (mode === "signup") {
        const redirectTo = new URL("/auth/callback", window.location.origin);
        redirectTo.searchParams.set("next", returnPath());

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: name.trim(),
            },
            emailRedirectTo: redirectTo.toString(),
          },
        });

        if (error) throw error;

        if (data.session) {
          finishAuthentication();
        } else {
          setFeedback("Your account has been created. Please check your email and confirm your address before signing in.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        finishAuthentication();
      }
    } catch (error) {
      setFeedback(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  async function signInWithGoogle() {
    if (loading) return;

    setLoading(true);
    setFeedback("");

    try {
      const supabase = createClient();
      const redirectTo = new URL("/auth/callback", window.location.origin);
      redirectTo.searchParams.set("next", returnPath());

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectTo.toString(),
        },
      });

      if (error) throw error;

      if (data.url) {
        window.location.assign(data.url);
      } else {
        throw new Error("Google sign-in could not be started.");
      }
    } catch (error) {
      setFeedback(friendlyAuthError(error, "Google sign-in could not be started. Please try again."));
      setLoading(false);
    }
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const isReset = mode === "reset";
  const Wrapper = modal ? "div" : "main";

  return (
    <Wrapper
      className={`${styles.page} ${modal ? styles.modalPage : ""}`}
      data-mode={mode}
      onMouseDown={modal ? (event) => {
        if (event.target === event.currentTarget) onClose?.();
      } : undefined}
    >
      <div className={styles.backdrop} aria-hidden="true" />

      <section
        className={styles.authWindow}
        aria-label="VOYAGE authentication"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {modal && (
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close authentication"
          >
            ×
          </button>
        )}
        <aside className={styles.visual}>
          <Link href="/" className={styles.brand}>VOYAGE</Link>

          <div className={styles.visualCopy}>
            <span className={styles.eyebrow}>TRAVEL · PLAN · JOURNEY</span>
            <h1>
              {isSignup ? (
                <>The world<br />is yours<br />to explore.</>
              ) : (
                <>Plan<br />Explore<br />Travel.</>
              )}
            </h1>
            <p>
              {isSignup
                ? "Create your account and make room for journeys worth remembering."
                : "Your next journey is just a sign in away."}
            </p>
          </div>

          <span className={styles.visualFoot}>TRAVEL, THOUGHTFULLY PLANNED</span>
        </aside>

        <section className={styles.formSide}>
          {!modal && (
            <Link href="/" className={styles.close} aria-label="Close and return home">
              ×
            </Link>
          )}

          <div className={styles.formCard}>
            {!isForgot && !isReset ? (
              <div className={styles.tabs} role="tablist" aria-label="Authentication type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignup}
                  className={`${styles.tab} ${!isSignup ? styles.tabActive : ""}`}
                  onClick={() => switchMode("signin")}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignup}
                  className={`${styles.tab} ${isSignup ? styles.tabActive : ""}`}
                  onClick={() => switchMode("signup")}
                >
                  Sign Up
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.backLink}
                onClick={() => switchMode("signin")}
              >
                ← Back to sign in
              </button>
            )}

            <h2>
              {isReset
                ? "Choose New Password"
                : mode === "signin"
                  ? "Welcome Back"
                  : isSignup
                    ? "Begin Your Journey"
                    : "Forgot Password?"}
            </h2>

            <p className={styles.intro}>
              {isReset
                ? "Enter a new password for your VOYAGE account."
                : mode === "signin"
                  ? "Sign in to continue your journeys."
                  : isSignup
                    ? "Create your account and start exploring."
                    : "Enter your email to receive a password recovery link."}
            </p>

            <form onSubmit={submit}>
              {isSignup && (
                <div className={styles.field}>
                  <label htmlFor="auth-name">Full name</label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your full name"
                    required
                  />
                </div>
              )}

              {!isReset && (
                <div className={styles.field}>
                  <label htmlFor="auth-email">Email address</label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              )}

              {!isForgot && (
                <div className={styles.field}>
                  <label htmlFor="auth-password">
                    {isReset ? "New password" : "Password"}
                  </label>
                  <div className={styles.passwordWrap}>
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isSignup || isReset ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={
                        isSignup || isReset
                          ? "At least 8 characters"
                          : "Enter your password"
                      }
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className={styles.passwordToggle}
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              )}

              {mode === "signin" && (
                <div className={styles.metaRow}>
                  <span />
                  <button type="button" onClick={() => switchMode("forgot")}>
                    Forgot Password?
                  </button>
                </div>
              )}

              {isSignup && (
                <p className={styles.terms}>
                  By creating an account, you agree to our{" "}
                  <Link href="/terms">Terms</Link> and{" "}
                  <Link href="/privacy">Privacy Policy</Link>.
                </p>
              )}

              <button
                className={styles.submit}
                type="submit"
                disabled={loading}
                aria-busy={loading}
              >
                {loading
                  ? "Please wait..."
                  : mode === "signin"
                    ? "Sign In  →"
                    : mode === "signup"
                      ? "Create Account  →"
                      : isReset
                        ? "Update Password  →"
                        : "Send Recovery Email  →"}
              </button>
            </form>

            {!isForgot && !isReset && (
              <>
                <div className={styles.divider}>Or continue with</div>

                <div className={styles.social}>
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    disabled={loading}
                  >
                    <span className={styles.googleMark}>G</span>
                    Google
                  </button>
                </div>
              </>
            )}

            {feedback && (
              <p className={styles.feedback} role="status" aria-live="polite">
                {feedback}
              </p>
            )}
          </div>
        </section>
      </section>
    </Wrapper>
  );
}
