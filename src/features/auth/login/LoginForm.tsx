import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Mail, Lock, ArrowRight } from "lucide-react";
import { INPUT_CLASS, PRIMARY_BUTTON_CLASS } from "./constants";
import ErrorBox from "./ErrorBox";
import type { LoginFormState } from "./useLoginForm";

interface Props {
  form: LoginFormState;
  error: string | null;
  loading: boolean;
  googleLoading: boolean;
  onForgot: () => void;
}

export default function LoginForm({
  form,
  error,
  loading,
  googleLoading,
  onForgot,
}: Props) {
  const { t } = useTranslation("login");
  const {
    email,
    setEmail,
    password,
    setPassword,
    showPass,
    setShowPass,
    rememberMe,
    setRememberMe,
    submit,
  } = form;

  return (
    <>
      <div className="mb-4">
        <h3 className="font-serif italic text-xl text-gray-800 font-normal">
          {t("loginForm.title")}
        </h3>

        <p className="text-[11px] text-gray-500 mt-1">
          {t("loginForm.subtitle")}
        </p>
      </div>

      <div className="space-y-3">
        <div className="relative flex items-center">
          <Mail
            className="absolute left-3 text-gray-400"
            size={15}
          />

          <input
            type="email"
            placeholder={t("loginForm.email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className={`${INPUT_CLASS} pr-4`}
            autoComplete="email"
          />
        </div>

        <div className="relative flex items-center">
          <Lock
            className="absolute left-3 text-gray-400"
            size={15}
          />

          <input
            type={showPass ? "text" : "password"}
            placeholder={t("loginForm.password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className={`${INPUT_CLASS} pr-10`}
            autoComplete="current-password"
          />

          <button
            type="button"
            onClick={() => setShowPass(!showPass)}
            aria-label={
              showPass ? t("password.hide") : t("password.show")
            }
            className="absolute right-3 text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px] pt-0.5">
          <label className="flex items-center gap-2 text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="checkbox checkbox-xs rounded border-gray-300 text-[var(--primary)] focus:ring-[var(--primary)]"
            />

            <span>{t("loginForm.remember")}</span>
          </label>

          <button
            type="button"
            onClick={onForgot}
            className="text-[var(--primary)] hover:underline font-medium"
          >
            {t("loginForm.forgot")}
          </button>
        </div>
      </div>


        {error && <ErrorBox message={error} />}

      <button
        onClick={submit}
        disabled={loading || googleLoading}
        className={`${PRIMARY_BUTTON_CLASS} mt-4`}
      >
        {loading ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <>
            <span>{t("loginForm.submit")}</span>
            <ArrowRight size={16} />
          </>
        )}
      </button>
    </>
  );
}
