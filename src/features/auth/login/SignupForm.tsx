import { useTranslation } from "react-i18next";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { INPUT_CLASS, PRIMARY_BUTTON_CLASS } from "./constants";
import ErrorBox from "./ErrorBox";
import type { SignupFormState } from "./useSignupForm";

interface Props {
  form: SignupFormState;
  error: string | null;
  loading: boolean;
  googleLoading: boolean;
}

export default function SignupForm({
  form,
  error,
  loading,
  googleLoading,
}: Props) {
  const { t } = useTranslation("login");
  const {
    signupName,
    setSignupName,
    signupEmail,
    setSignupEmail,
    signupPassword,
    setSignupPassword,
    signupConfirm,
    setSignupConfirm,
    showSignupPass,
    setShowSignupPass,
    signupSentTo,
    submit,
  } = form;

  return (
    <>
      <div className="mb-4">
        <h3 className="font-serif italic text-xl text-gray-800 font-normal">
          {t("signupForm.title")}
        </h3>

        <p className="text-[11px] text-gray-500 mt-1">
          {t("signupForm.subtitle")}
        </p>
      </div>

      <div className="space-y-3">
        <div className="relative flex items-center">
          <UserIcon
            className="absolute left-3 text-gray-400"
            size={15}
          />

          <input
            type="text"
            placeholder={t("signupForm.name")}
            value={signupName}
            onChange={(e) => setSignupName(e.target.value)}
            className={`${INPUT_CLASS} pr-4`}
            autoComplete="name"
          />
        </div>

        <div className="relative flex items-center">
          <Mail
            className="absolute left-3 text-gray-400"
            size={15}
          />

          <input
            type="email"
            placeholder={t("signupForm.email")}
            value={signupEmail}
            onChange={(e) => setSignupEmail(e.target.value)}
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
            type={showSignupPass ? "text" : "password"}
            placeholder={t("signupForm.password")}
            value={signupPassword}
            onChange={(e) => setSignupPassword(e.target.value)}
            className={`${INPUT_CLASS} pr-10`}
            autoComplete="new-password"
          />

          <button
            type="button"
            onClick={() => setShowSignupPass(!showSignupPass)}
            aria-label={
              showSignupPass
                ? t("password.hide")
                : t("password.show")
            }
            className="absolute right-3 text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showSignupPass ? (
              <EyeOff size={15} />
            ) : (
              <Eye size={15} />
            )}
          </button>
        </div>

        <div className="relative flex items-center">
          <Lock
            className="absolute left-3 text-gray-400"
            size={15}
          />

          <input
            type={showSignupPass ? "text" : "password"}
            placeholder={t("signupForm.confirm")}
            value={signupConfirm}
            onChange={(e) => setSignupConfirm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className={`${INPUT_CLASS} pr-4`}
            autoComplete="new-password"
          />
        </div>
      </div>


        {error && <ErrorBox message={error} />}


      {signupSentTo && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-xl p-3 mt-3 flex items-start gap-2">
          <CheckCircle2 size={15} className="shrink-0 mt-0.5" />

          <div className="space-y-1">
            <p>{t("signupSent.title")}</p>
            <p className="font-semibold text-sm text-emerald-800 break-all">
              {signupSentTo}
            </p>
            <p className="text-emerald-700/80">
              {t("signupSent.hint")}
            </p>
          </div>
        </div>
      )}

      <button
        onClick={submit}
        disabled={loading || googleLoading}
        className={`${PRIMARY_BUTTON_CLASS} mt-4`}
      >
        {loading ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <>
            <span>{t("signupForm.submit")}</span>
            <ArrowRight size={16} />
          </>
        )}
      </button>
    </>
  );
}
