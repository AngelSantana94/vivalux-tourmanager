import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Mail, ArrowRight, CheckCircle2 } from "lucide-react";
import { useAuth } from "../AuthContext";
import { EMAIL_RE, PRIMARY_BUTTON_CLASS } from "./constants";
import IconInput from "./IconInput";
import ModalShell from "./ModalShell";
import ModalHeading from "./ModalHeading";
import ErrorBox from "./ErrorBox";

const RESET_ERROR_KEYS = {
  not_found: "forgot.errors.notFound",
  rate_limited: "forgot.errors.rateLimit",
  error: "forgot.errors.generic",
} as const;

export default function ForgotPasswordModal({
  initialEmail,
  onClose,
}: {
  initialEmail: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("login");
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);

    const clean = email.trim();

    if (!clean) {
      setError(t("forgot.errors.missingEmail"));
      return;
    }

    if (!EMAIL_RE.test(clean)) {
      setError(t("validation.invalidEmail"));
      return;
    }

    setLoading(true);
    const status = await requestPasswordReset(clean);
    setLoading(false);

    if (status === "sent") {
      setSentTo(clean);
      return;
    }

    setError(t(RESET_ERROR_KEYS[status]));
  }

  return (
    <ModalShell title={t("forgot.title")} onClose={onClose}>
      {sentTo ? (
        <div className="text-center py-4">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600 mb-3" />

          <h3 className="font-serif italic text-xl text-gray-800">
            {t("forgot.success.title")}
          </h3>

          <p className="text-xs text-gray-500 mt-2">
            {t("forgot.success.text")}
          </p>

          {/* El email se muestra bien visible para detectar errores al escribirlo */}
          <p className="text-sm font-semibold text-gray-800 mt-2 bg-[var(--bg-card)] rounded-xl py-2.5 px-3 break-all">
            {sentTo}
          </p>

          <p className="text-[11px] text-gray-500 mt-3">
            {t("forgot.success.hint")}
          </p>

          <button
            type="button"
            onClick={() => setSentTo(null)}
            className="mt-4 text-xs text-[var(--primary)] hover:underline font-medium"
          >
            {t("forgot.success.other")}
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`${PRIMARY_BUTTON_CLASS} mt-4`}
          >
            {t("forgot.back")}
          </button>
        </div>
      ) : (
        <>
          <ModalHeading
            title={t("forgot.title")}
            subtitle={t("forgot.subtitle")}
          />

          <IconInput
            icon={<Mail size={15} />}
            type="email"
            placeholder={t("forgot.email")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            autoComplete="email"
            autoFocus
          />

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
                <span>{t("forgot.submit")}</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full mt-3 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            {t("forgot.back")}
          </button>
        </>
      )}
    </ModalShell>
  );
}
