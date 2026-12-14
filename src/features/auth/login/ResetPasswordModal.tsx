import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Lock, ArrowRight } from "lucide-react";
import { useAuth } from "../AuthContext";
import { INPUT_CLASS, MIN_PASSWORD, PRIMARY_BUTTON_CLASS } from "./constants";
import ModalShell from "./ModalShell";
import ModalHeading from "./ModalHeading";
import ErrorBox from "./ErrorBox";

export default function ResetPasswordModal() {
  const { t } = useTranslation("login");
  const { updatePassword, signOut } = useAuth();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError(null);

    if (!password || !confirm) {
      setError(t("reset.errors.missing"));
      return;
    }

    if (password !== confirm) {
      setError(t("errors.passwordMismatch"));
      return;
    }

    if (password.length < MIN_PASSWORD) {
      setError(t("errors.passwordShort", { min: MIN_PASSWORD }));
      return;
    }

    setLoading(true);
    const result = await updatePassword(password);
    setLoading(false);

    if (!result.error) return; // el guía entra a la app automáticamente

    if (result.code === "same_password") setError(t("reset.errors.same"));
    else if (result.code === "weak_password") setError(t("reset.errors.weak"));
    else setError(t("reset.errors.generic"));
  }

  // Cerrar el modal cancela la recuperación y cierra la sesión temporal.
  return (
    <ModalShell title={t("reset.title")} onClose={() => void signOut()}>
      <ModalHeading title={t("reset.title")} subtitle={t("reset.subtitle")} />

      <div className="space-y-3">
        <div className="relative flex items-center">
          <Lock className="absolute left-3 text-gray-400" size={15} />

          <input
            type={showPass ? "text" : "password"}
            placeholder={t("reset.password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${INPUT_CLASS} pr-10`}
            autoComplete="new-password"
            autoFocus
          />

          <button
            type="button"
            onClick={() => setShowPass(!showPass)}
            aria-label={showPass ? t("password.hide") : t("password.show")}
            className="absolute right-3 text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        <div className="relative flex items-center">
          <Lock className="absolute left-3 text-gray-400" size={15} />

          <input
            type={showPass ? "text" : "password"}
            placeholder={t("reset.confirm")}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            className={`${INPUT_CLASS} pr-4`}
            autoComplete="new-password"
          />
        </div>
      </div>

      {error && <ErrorBox message={error} />}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={loading}
        className={`${PRIMARY_BUTTON_CLASS} mt-4`}
      >
        {loading ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <>
            <span>{t("reset.submit")}</span>
            <ArrowRight size={16} />
          </>
        )}
      </button>
    </ModalShell>
  );
}
