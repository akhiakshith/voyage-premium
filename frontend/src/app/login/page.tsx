import { Suspense } from "react";
import type { Metadata } from "next";
import AuthExperience from "./AuthExperience";

export const metadata: Metadata = {
  title: "Sign in to VOYAGE",
  description: "Sign in or create your VOYAGE account.",
};

type LoginPageProps = {
  searchParams: Promise<{ mode?: string | string[]; error?: string | string[] }>;
};

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const isReset = params.mode === "reset";
  const hasCallbackError = params.error === "auth_callback";

  return (
    <AuthExperience
      initialMode={isReset ? "reset" : "signin"}
      initialFeedback={
        isReset
          ? "Choose a new password for your account."
          : hasCallbackError
            ? "We couldn't complete sign-in. The link may have expired, or the redirect URL may not be configured. Please try again."
            : ""
      }
    />
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense fallback={<AuthExperience />}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
