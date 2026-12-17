"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { confirmationDestination } from "@/lib/supabase/auth-shared";

type ConfirmationState = "working" | "error";

export default function ConfirmEmailPage() {
  const [state, setState] = useState<ConfirmationState>("working");
  const [message, setMessage] = useState(
    "Confirming your email and preparing your account…",
  );

  useEffect(() => {
    async function confirmSession() {
      const currentUrl = new URL(window.location.href);
      const hash = currentUrl.hash.startsWith("#")
        ? currentUrl.hash.slice(1)
        : currentUrl.hash;
      const params = new URLSearchParams(hash);
      const code = currentUrl.searchParams.get("code");
      const tokenHash = params.get("token_hash") ?? currentUrl.searchParams.get("token_hash");
      const tokenType = params.get("token_hash") !== null
        ? params.get("type")
        : currentUrl.searchParams.get("type");
      const errorDescription = params.get("error_description") ?? currentUrl.searchParams.get("error_description");

      // Remove tokens and auth error details from the visible URL/history as soon
      // as they have been read. URLSearchParams has already decoded the value.
      currentUrl.searchParams.delete("code");
      currentUrl.searchParams.delete("token_hash");
      currentUrl.searchParams.delete("type");
      currentUrl.searchParams.delete("error");
      currentUrl.searchParams.delete("error_code");
      currentUrl.searchParams.delete("error_description");
      window.history.replaceState(
        {},
        "",
        `${currentUrl.pathname}${currentUrl.search}`,
      );

      if (errorDescription) {
        setState("error");
        setMessage(
          "This confirmation link could not be verified. Request a new link or try signing in.",
        );
        return;
      }

      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const expiresIn = Number(params.get("expires_in"));

      if (
        !tokenHash && !code && (
          !accessToken ||
          !refreshToken ||
          !Number.isFinite(expiresIn) ||
          expiresIn <= 0
        )
      ) {
        setState("error");
        setMessage(
          "This confirmation link is incomplete or has expired. Request a new confirmation email, or sign in if you have already confirmed your address.",
        );
        return;
      }

      try {
        const response = await fetch("/auth/session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(tokenHash
            ? { tokenHash, type: tokenType, flow: "confirmation" }
            : code
              ? { code, flow: "confirmation" }
              : { accessToken, refreshToken, expiresIn, flow: "confirmation" }),
        });

        if (!response.ok) {
          setState("error");
          setMessage(
            response.status === 503
              ? "We could not finish confirmation right now. Try again, or sign in if your email is already confirmed."
              : "We could not verify your email confirmation. The link may be invalid, expired or already used. Request a new link, or sign in if your email is already confirmed.",
          );
          return;
        }

        const result = (await response.json().catch(() => null)) as {
          accountType?: "student" | "provider";
        } | null;

        window.location.replace(
          confirmationDestination(
            result?.accountType === "provider" ? "provider" : "student",
            currentUrl.searchParams.get("next"),
          ),
        );
      } catch {
        setState("error");
        setMessage(
          "Your email link was opened, but we could not connect to finish signing you in. Check your connection and try signing in again.",
        );
      }
    }

    void confirmSession();
  }, []);

  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 py-16">
      <div className="mx-auto max-w-xl rounded-3xl border border-[var(--border)] bg-white p-7 sm:p-10">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Email confirmation
        </p>

        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--forest)]">
          {state === "working"
            ? "Finishing your sign-up"
            : "Confirmation needs attention"}
        </h1>

        <p className="mt-4 leading-7 text-[var(--muted)]">{message}</p>

        {state === "error" ? (
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
          >
            Go to sign in
          </Link>
        ) : (
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-[var(--cream)]">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-[var(--gold)]" />
          </div>
        )}
      </div>
    </main>
  );
}
