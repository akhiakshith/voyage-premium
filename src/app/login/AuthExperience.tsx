"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import styles from "./auth.module.css";

type Mode = "signin" | "signup" | "forgot";

export default function AuthExperience({
  modal = false,
  onClose,
}: {
  modal?: boolean;
  onClose?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, setFeedback] = useState("");

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setFeedback("");
    setShowPassword(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (mode === "forgot") {
      setFeedback(`Password reset is coming soon. We’ll reach out to ${email} when it’s available.`);
    } else if (mode === "signup") {
      setFeedback("Account creation is coming soon. Thanks for your interest in VOYAGE.");
    } else {
      setFeedback("Secure sign-in is coming soon.");
    }
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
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

      <section className={styles.authWindow} aria-label="VOYAGE authentication" onMouseDown={(event) => event.stopPropagation()}>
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
          {modal ? (
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label="Close authentication"
            >
              ×
            </button>
          ) : (
            <Link href="/" className={styles.close} aria-label="Close and return home">
              ×
            </Link>
          )}

          <div className={styles.formCard}>
            {!isForgot ? (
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
              {mode === "signin"
                ? "Welcome Back"
                : mode === "signup"
                  ? "Begin Your Journey"
                  : "Forgot Password?"}
            </h2>

            <p className={styles.intro}>
              {mode === "signin"
                ? "Sign in to continue your journeys."
                : mode === "signup"
                  ? "Create your account and start exploring."
                  : "Enter your email to prepare a password reset request."}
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

              {!isForgot && (
                <div className={styles.field}>
                  <label htmlFor="auth-password">Password</label>
                  <div className={styles.passwordWrap}>
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={isSignup ? "At least 8 characters" : "Enter your password"}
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
                  <label className={styles.remember}>
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                    />
                    Remember me
                  </label>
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

              <button className={styles.submit} type="submit">
                {mode === "signin"
                  ? "Sign In  →"
                  : mode === "signup"
                    ? "Create Account  →"
                    : "Prepare Reset Request  →"}
              </button>
            </form>

            {!isForgot && (
              <>
                <div className={styles.divider}>Or continue with</div>

                <div className={styles.social}>
                  <button
                    type="button"
                    onClick={() => setFeedback("Google sign-in is coming soon.")}
                  >
                    <span className={styles.googleMark}>G</span>
                    Google
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedback("Apple sign-in is coming soon.")}
                  >
                    <span className={styles.appleMark}>●</span>
                    Apple
                  </button>
                </div>
              </>
            )}

            {feedback && (
              <p className={styles.feedback} role="status">
                {feedback}
              </p>
            )}
          </div>
        </section>
      </section>
    </Wrapper>
  );
}
