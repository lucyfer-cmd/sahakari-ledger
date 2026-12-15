import { zodResolver } from "@hookform/resolvers/zod";
import type { ParseKeys } from "i18next";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router";
import { z } from "zod";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LanguageToggle } from "../components/LanguageToggle";

// Messages are translation keys; they are translated when shown.
const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "auth.validation.emailRequired")
    .pipe(z.email("auth.validation.emailInvalid")),
  password: z.string().min(1, "auth.validation.passwordRequired"),
});

type LoginForm = z.input<typeof loginSchema>;

type SubmitErrorKey =
  | "auth.errors.invalidCredentials"
  | "auth.errors.tooManyAttempts"
  | "auth.errors.network"
  | "auth.errors.generic";

function submitErrorKey(error: unknown): SubmitErrorKey {
  if (error instanceof ApiError) {
    if (error.code === "INVALID_CREDENTIALS") return "auth.errors.invalidCredentials";
    if (error.code === "TOO_MANY_ATTEMPTS") return "auth.errors.tooManyAttempts";
    if (error.code === "NETWORK_ERROR") return "auth.errors.network";
  }
  return "auth.errors.generic";
}

/** Only follow in-app paths, never other sites. */
function safeRedirect(from: unknown): string {
  if (typeof from !== "string") return "/";
  if (!from.startsWith("/") || from.startsWith("//") || from.startsWith("/login")) return "/";
  return from;
}

const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 " +
  "shadow-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 " +
  "aria-[invalid=true]:border-red-500";

export default function LoginPage() {
  const { t } = useTranslation();
  const { state, login } = useAuth();
  const location = useLocation();
  const [submitError, setSubmitError] = useState<SubmitErrorKey | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setSubmitError(null);
    try {
      await login(email, password);
    } catch (error) {
      setSubmitError(submitErrorKey(error));
    }
  });

  if (state.status === "loading") {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center text-slate-600">
        {t("auth.checkingSession")}
      </div>
    );
  }

  if (state.status === "authenticated") {
    const from = (location.state as { from?: unknown } | null)?.from;
    return <Navigate to={safeRedirect(from)} replace />;
  }

  const emailMessage = errors.email?.message;
  const passwordMessage = errors.password?.message;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6">
      <div className="mb-4 flex w-full max-w-sm justify-end">
        <LanguageToggle />
      </div>

      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <p className="text-sm font-semibold text-slate-500">{t("app.name")}</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{t("auth.login.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("auth.login.subtitle")}</p>

        {state.reason === "expired" && (
          <p
            role="status"
            className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200"
          >
            {t("auth.sessionExpired")}
          </p>
        )}

        <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              {t("auth.login.email")}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              autoFocus
              aria-invalid={emailMessage ? true : undefined}
              aria-describedby={emailMessage ? "email-error" : undefined}
              className={inputClass}
              {...register("email")}
            />
            {emailMessage && (
              <p id="email-error" className="mt-1 text-sm text-red-600">
                {t(emailMessage as ParseKeys)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              {t("auth.login.password")}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={passwordMessage ? true : undefined}
              aria-describedby={passwordMessage ? "password-error" : undefined}
              className={inputClass}
              {...register("password")}
            />
            {passwordMessage && (
              <p id="password-error" className="mt-1 text-sm text-red-600">
                {t(passwordMessage as ParseKeys)}
              </p>
            )}
          </div>

          {submitError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {t(submitError)}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {isSubmitting ? t("auth.login.submitting") : t("auth.login.submit")}
          </button>
        </form>
      </div>
    </main>
  );
}
