import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthContext";
import LanguageSwitcher from "../i18n/LanguageSwitcher";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  ShieldCheck,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Phone,
  Plus,
  X,
} from "lucide-react";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "../i18n";

type Mode = "login" | "signup";

const MIN_PASSWORD = 6;

// Validación sencilla de formato de email (evita typos tipo "ignacio@gmail").
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ── Soporte (formulario de ayuda) ──
// Se envía desde el frontend con FormSubmit (https://formsubmit.co), sin
// backend propio. La PRIMERA vez que alguien envíe el formulario, FormSubmit
// te manda un email de activación a esta dirección: pulsa el enlace y listo.
// Después te mandan un identificador aleatorio: sustituye SUPPORT_EMAIL por
// ese identificador para no dejar tu email visible en el código de la web.
const SUPPORT_EMAIL = "ignaciosantana373@gmail.com";
const SUPPORT_ENDPOINT = `https://formsubmit.co/ajax/${SUPPORT_EMAIL}`;
const MAX_FILES = 3;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // FormSubmit admite 10 MB en total

// Páginas legales (Google las exige públicas y accesibles sin iniciar sesión).
// Se abren en una pestaña nueva; las rutas se resuelven en App.tsx.
const LEGAL_LINKS = {
  cookies: "/cookies",
  privacy: "/privacy",
  terms: "/terms",
} as const;

const LEGAL_ORDER = ["cookies", "privacy", "terms"] as const;

// Si el guía llega con un enlace de recuperación caducado o ya usado,
// Supabase lo redirige con "error_code=otp_expired". Se lee al cargar el
// módulo, antes de que nada pueda limpiar la URL.
const HAD_EXPIRED_LINK =
  typeof window !== "undefined" &&
  /error_code=otp_expired/.test(
    window.location.hash + window.location.search,
  );

const INPUT_CLASS =
  "w-full bg-[var(--bg-card)] text-gray-800 placeholder-gray-400 text-xs py-2.5 pl-10 rounded-xl border border-transparent focus:border-[var(--primary)] focus:bg-white focus:outline-none transition-all";

const TEXTAREA_CLASS =
  "w-full bg-[var(--bg-card)] text-gray-800 placeholder-gray-400 text-xs p-3 rounded-xl border border-transparent focus:border-[var(--primary)] focus:bg-white focus:outline-none transition-all resize-none";

const BUTTON_CLASS =
  "w-full py-3.5 text-sm font-medium rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50";

const PRIMARY_BUTTON_CLASS = `${BUTTON_CLASS} bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-md hover:shadow-lg`;

const FEATURES = [
  {
    key: "manage",
    path: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  },
  {
    key: "group",
    path: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  { key: "pocket", path: "M12 18l9-5-9-5-9 5 9 5z" },
] as const;

/* ════════════════════════════════════════════════════════════════════
   COMPONENTES AUXILIARES DE LOS MODALES
════════════════════════════════════════════════════════════════════ */

// Input con icono a la izquierda (se usa solo dentro de los modales).
function IconInput({
  icon,
  className = "",
  ...props
}: { icon: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative flex items-center">
      <span className="absolute left-3 text-gray-400">{icon}</span>
      <input {...props} className={`${INPUT_CLASS} pr-4 ${className}`} />
    </div>
  );
}

// Contenedor de modal: pantalla completa en móvil, centrado en portátil.
// Se cierra con la X o con Escape (no con clic fuera, para no perder lo escrito).
function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("login");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 md:flex md:items-center md:justify-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative bg-white w-full h-full overflow-y-auto md:h-auto md:max-h-[90vh] md:max-w-lg md:rounded-3xl md:shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("modal.close")}
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
        >
          <X size={16} />
        </button>

        <div className="p-5 sm:p-6 pt-14 md:pt-6">{children}</div>
      </div>
    </div>
  );
}

function ModalHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-4 pr-8">
      <h3 className="font-serif italic text-xl text-gray-800 font-normal">
        {title}
      </h3>
      {subtitle && <p className="text-[11px] text-gray-500 mt-1">{subtitle}</p>}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl p-3 mt-3">
      {message}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════
   MODAL: AYUDA / SOPORTE
════════════════════════════════════════════════════════════════════ */

type Attachment = { id: string; file: File; url: string };

// Reduce capturas y fotos del móvil (máx. 1600 px, JPEG) para que quepan
// sin problema en el límite de envío.
async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.8),
    );
    if (!blob || blob.size >= file.size) return file;

    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

function SupportModal({
  initialEmail,
  onClose,
}: {
  initialEmail: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Libera las URLs de previsualización al cerrar el modal.
  const attachmentsRef = useRef<Attachment[]>([]);
  attachmentsRef.current = attachments;
  useEffect(
    () => () => attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.url)),
    [],
  );

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!picked.length) return;

    setError(null);

    const images = picked.filter((f) => f.type.startsWith("image/"));
    if (images.length !== picked.length) {
      setError(t("support.errors.fileType"));
    }

    const room = Math.max(0, MAX_FILES - attachments.length);
    const processed = await Promise.all(
      images.slice(0, room).map(compressImage),
    );

    setAttachments((prev) => [
      ...prev,
      ...processed.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        url: URL.createObjectURL(file),
      })),
    ]);
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((a) => a.id !== id);
    });
  }

  async function handleSubmit() {
    setError(null);

    const cleanEmail = email.trim();

    if (!name.trim() || !cleanEmail || !message.trim()) {
      setError(t("support.errors.missing"));
      return;
    }

    if (!EMAIL_RE.test(cleanEmail)) {
      setError(t("validation.invalidEmail"));
      return;
    }

    const totalBytes = attachments.reduce((sum, a) => sum + a.file.size, 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      setError(t("support.errors.tooBig"));
      return;
    }

    setSending(true);

    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("email", cleanEmail); // FormSubmit lo usa como Reply-To
      fd.append("phone", phone.trim() || "—");
      fd.append("message", message.trim());
      fd.append("language", i18n.language);
      fd.append("page", window.location.href);
      fd.append("browser", navigator.userAgent);
      fd.append("_subject", `Soporte VivaLux Tour Manager — ${name.trim()}`);
      fd.append("_template", "table");
      fd.append("_captcha", "false");
      attachments.forEach((a) => fd.append("attachment", a.file));

      const res = await fetch(SUPPORT_ENDPOINT, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: fd,
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === "false" || json?.success === false) {
        throw new Error("send_failed");
      }

      setSentTo(cleanEmail);
    } catch {
      setError(t("support.errors.send"));
    } finally {
      setSending(false);
    }
  }

  return (
    <ModalShell title={t("support.title")} onClose={onClose}>
      {sentTo ? (
        <div className="text-center py-6">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600 mb-3" />

          <h3 className="font-serif italic text-xl text-gray-800">
            {t("support.success.title")}
          </h3>

          <p className="text-xs text-gray-500 mt-2">
            {t("support.success.text")}
          </p>
          <p className="text-sm font-semibold text-gray-800 mt-1 break-all">
            {sentTo}
          </p>

          <button
            type="button"
            onClick={onClose}
            className={`${PRIMARY_BUTTON_CLASS} mt-6`}
          >
            {t("modal.close")}
          </button>
        </div>
      ) : (
        <>
          <ModalHeading
            title={t("support.title")}
            subtitle={t("support.subtitle")}
          />

          <div className="space-y-3">
            <IconInput
              icon={<UserIcon size={15} />}
              type="text"
              placeholder={t("support.name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />

            <IconInput
              icon={<Mail size={15} />}
              type="email"
              placeholder={t("support.email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />

            <IconInput
              icon={<Phone size={15} />}
              type="tel"
              placeholder={t("support.phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
            />

            <textarea
              rows={5}
              maxLength={3000}
              placeholder={t("support.messagePlaceholder")}
              aria-label={t("support.message")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={TEXTAREA_CLASS}
            />

            <div>
              <p className="text-[11px] text-gray-500 mb-1.5">
                {t("support.attachments")}
              </p>

              <div className="flex flex-wrap gap-2">
                {attachments.map((a) => (
                  <div
                    key={a.id}
                    className="relative w-16 h-16 rounded-xl overflow-hidden border border-gray-200"
                  >
                    <img
                      src={a.url}
                      alt=""
                      className="w-full h-full object-cover"
                    />

                    <button
                      type="button"
                      onClick={() => removeAttachment(a.id)}
                      aria-label={t("support.removeFile")}
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}

                {attachments.length < MAX_FILES && (
                  <label
                    title={t("support.addFile")}
                    className="w-16 h-16 rounded-xl border-2 border-dashed border-gray-300 hover:border-[var(--primary)] text-gray-400 hover:text-[var(--primary)] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Plus size={20} />
                    <span className="sr-only">{t("support.addFile")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFiles}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <p className="text-[10px] text-gray-400 mt-1.5">
                {t("support.maxFiles", { max: MAX_FILES })}
              </p>
            </div>
          </div>

          {error && <ErrorBox message={error} />}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={sending}
            className={`${PRIMARY_BUTTON_CLASS} mt-4`}
          >
            {sending ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <>
                <span>{t("support.submit")}</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </>
      )}
    </ModalShell>
  );
}

/* ════════════════════════════════════════════════════════════════════
   MODAL: ¿OLVIDASTE TU CONTRASEÑA?
════════════════════════════════════════════════════════════════════ */

const RESET_ERROR_KEYS = {
  not_found: "forgot.errors.notFound",
  rate_limited: "forgot.errors.rateLimit",
  error: "forgot.errors.generic",
} as const;

function ForgotPasswordModal({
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

/* ════════════════════════════════════════════════════════════════════
   MODAL: NUEVA CONTRASEÑA (el guía llega desde el email de recuperación)
════════════════════════════════════════════════════════════════════ */

function ResetPasswordModal() {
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

/* ════════════════════════════════════════════════════════════════════
   PÁGINA DE LOGIN
════════════════════════════════════════════════════════════════════ */

export default function LoginPage() {
  const { t, i18n } = useTranslation("login");
  const { t: tc } = useTranslation("common");
  const { signIn, signUp, signInWithGoogle, isRecovery } = useAuth();

  const [mode, setMode] = useState<Mode>("login");

  // ── Modales ──
  const [helpOpen, setHelpOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [linkExpired, setLinkExpired] = useState(HAD_EXPIRED_LINK);

  // ── Login ──
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // ── Crear cuenta ──
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [showSignupPass, setShowSignupPass] = useState(false);
  // Email al que se envió la confirmación (se muestra para detectar typos)
  const [signupSentTo, setSignupSentTo] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Limpia de la URL el error del enlace caducado.
  useEffect(() => {
    if (HAD_EXPIRED_LINK) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setSignupSentTo(null);
  }

  function openForgot() {
    setLinkExpired(false);
    setForgotOpen(true);
  }

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      setError(t("errors.missingLogin"));
      return;
    }

    setLoading(true);
    setError(null);

    const err = await signIn(email.trim(), password);

    if (err) setError(err);

    setLoading(false);
  };

  const handleSignUp = async () => {
    setError(null);
    setSignupSentTo(null);

    const cleanEmail = signupEmail.trim();

    if (
      !signupName.trim() ||
      !cleanEmail ||
      !signupPassword ||
      !signupConfirm
    ) {
      setError(t("errors.missingSignup"));
      return;
    }

    if (!EMAIL_RE.test(cleanEmail)) {
      setError(t("validation.invalidEmail"));
      return;
    }

    if (signupPassword !== signupConfirm) {
      setError(t("errors.passwordMismatch"));
      return;
    }

    if (signupPassword.length < MIN_PASSWORD) {
      setError(t("errors.passwordShort", { min: MIN_PASSWORD }));
      return;
    }

    setLoading(true);

    const lang = i18n.language.slice(0, 2);
    const language: LanguageCode = SUPPORTED_LANGUAGES.some(
      (l) => l.code === lang,
    )
      ? (lang as LanguageCode)
      : "es";

    const { error: signUpError, needsEmailConfirmation } = await signUp(
      cleanEmail,
      signupPassword,
      signupName.trim(),
      language, // idioma elegido en el selector
    );

    setLoading(false);

    if (signUpError) {
      setError(signUpError);
      return;
    }

    if (needsEmailConfirmation) {
      setSignupSentTo(cleanEmail);

      setSignupName("");
      setSignupEmail("");
      setSignupPassword("");
      setSignupConfirm("");
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleLoading(true);

    const err = await signInWithGoogle();

    if (err) {
      setError(err);
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] font-sans text-[var(--text-main)]">
      {/* ── HEADER ── */}
      <header className="relative z-20 bg-[var(--header-bg)] text-white px-5 py-2.5 lg:px-6 hidden md:flex items-center justify-between shadow-md border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <img
            src="/vivalux-logo.png"
            alt="VivaLux Tour Manager"
            className="max-w-[60px] h-auto"
          />

          <span className="font-serif tracking-widest text-base lg:text-lg text-amber-200/90 font-medium">
            VIVALUX
          </span>

          <span className="text-white/30 text-sm font-light">|</span>

          <span className="text-[10px] lg:text-xs uppercase tracking-wider text-white/70 font-sans">
            Tour Manager
          </span>
        </div>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="flex items-center gap-2 text-[10px] lg:text-xs text-white/80 hover:text-white transition-colors"
        >
          <span>{t("header.help")}</span>
          <HelpCircle size={15} />
        </button>
      </header>

      {/* ── CONTENIDO ── */}
      <main className="relative flex-1 flex flex-col lg:flex-row min-h-0">
        {/* ─────────────────────────────────────────
            MOBILE BACKGROUND
        ───────────────────────────────────────── */}
        <div className="absolute inset-0 lg:hidden overflow-hidden">
          <img
            src="https://images.unsplash.com/photo-1513581166391-887a96ddeafd?q=80&w=1600&auto=format&fit=crop"
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />

          <div className="absolute inset-0 bg-gradient-to-br from-[#032018]/90 via-[#062e24]/75 to-[#000]/55" />
        </div>

        {/* ─────────────────────────────────────────
            COLUMNA IZQUIERDA DESKTOP
        ───────────────────────────────────────── */}
        <div className="hidden lg:flex lg:w-1/2 relative min-h-0 flex-col justify-between px-10 py-6 xl:px-12 xl:py-7 overflow-hidden text-white">
          <img
            src="https://images.unsplash.com/photo-1513581166391-887a96ddeafd?q=80&w=1600&auto=format&fit=crop"
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />

          <div className="absolute inset-0 bg-gradient-to-tr from-[#032018]/90 via-[#062e24]/75 to-black/30" />

          <div className="relative z-10 my-auto py-4 xl:py-6">
            <h1 className="font-serif text-3xl xl:text-4xl font-light leading-tight mb-3 text-amber-50/95 italic">
              {t("hero.line1")}
              <br />
              {t("hero.line2")}
              <br />
              <span className="font-normal not-italic text-white">
                {t("hero.line3")}
              </span>
            </h1>

            <p className="text-xs xl:text-sm text-white/80 max-w-md font-light leading-relaxed mb-5">
              {t("hero.text")}
            </p>

            <div className="space-y-3 max-w-md border-t border-white/10 pt-4">
              {FEATURES.map((f) => (
                <div key={f.key} className="flex items-start gap-3.5">
                  <div className="p-1.5 bg-white/10 rounded-lg text-amber-200">
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        d={f.path}
                      />
                    </svg>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-semibold text-white">
                      {t(`features.${f.key}.title`)}
                    </h3>
                    <p className="text-[10px] text-white/60">
                      {t(`features.${f.key}.text`)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 text-[10px] text-white/50 italic font-serif">
            {t("hero.motto")}
          </div>
        </div>

        {/* ─────────────────────────────────────────
            FORMULARIO
        ───────────────────────────────────────── */}
        <div className="relative z-10 lg:w-1/2 flex items-center justify-center min-h-screen md:min-h-0 p-3 sm:p-4 lg:p-5">
          <div className="w-full max-w-md flex flex-col gap-3">
            <div className="relative w-full bg-white rounded-3xl p-5 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.16)] border border-black/5">
              {/* Selector de idioma: esquina superior derecha de la tarjeta */}
              <LanguageSwitcher className="absolute top-3 right-3" />

              {/* Logo */}
              <div className="text-center mb-4">
                <img
                  src="/vivalux-logo.png"
                  alt="VivaLux Tour Manager"
                  className="max-w-[52px] h-auto mx-auto"
                />

                <h2 className="font-serif text-lg tracking-widest uppercase text-[var(--primary)] font-semibold">
                  VIVALUX
                </h2>

                <p className="text-[8px] uppercase tracking-[0.25em] text-gray-400 font-sans">
                  Tour Manager
                </p>
              </div>

              {/* Aviso: enlace de recuperación caducado o ya usado */}
              {linkExpired && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl p-3 mb-4">
                  {t("notices.linkExpired")}
                </div>
              )}

              {/* Tabs */}
              <div className="flex border-b border-gray-100 mb-4 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className={[
                    "flex-1 py-1.5 font-semibold text-center transition-colors",
                    mode === "login"
                      ? "text-[var(--primary)] border-b-2 border-[var(--primary)]"
                      : "text-gray-400 hover:text-gray-600",
                  ].join(" ")}
                >
                  {t("tabs.login")}
                </button>

                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className={[
                    "flex-1 py-1.5 font-semibold text-center transition-colors",
                    mode === "signup"
                      ? "text-[var(--primary)] border-b-2 border-[var(--primary)]"
                      : "text-gray-400 hover:text-gray-600",
                  ].join(" ")}
                >
                  {t("tabs.signup")}
                </button>
              </div>

              {mode === "login" ? (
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
                        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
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
                        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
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
                        onClick={openForgot}
                        className="text-[var(--primary)] hover:underline font-medium"
                      >
                        {t("loginForm.forgot")}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl p-3 mt-3">
                      {error}
                    </div>
                  )}

                  <button
                    onClick={handleSubmit}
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
              ) : (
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
                        onKeyDown={(e) => e.key === "Enter" && handleSignUp()}
                        className={`${INPUT_CLASS} pr-4`}
                        autoComplete="new-password"
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl p-3 mt-3">
                      {error}
                    </div>
                  )}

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
                    onClick={handleSignUp}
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
              )}

              {/* ── DIVISOR ── */}
              <div className="relative my-4 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-100" />
                </div>

                <span className="relative bg-white px-3 text-[9px] uppercase text-gray-400 font-mono">
                  {tc("or")}
                </span>
              </div>

              {/* ── GOOGLE ── */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading || googleLoading}
                className={`${BUTTON_CLASS} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}
              >
                {googleLoading ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />

                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />

                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />

                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>

                    <span>{t("google")}</span>
                  </>
                )}
              </button>

              {/* ── AVISO (en una línea) ── */}
              <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-emerald-800/80">
                <ShieldCheck size={13} className="shrink-0" />
                {t("restricted")}
              </p>
            </div>

            {/* Ayuda y enlaces legales en móvil: header y footer solo se ven desde md */}
            <div className="md:hidden flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="flex items-center gap-1.5 text-[11px] text-white/90 hover:text-white transition-colors"
              >
                <HelpCircle size={14} />
                <span>{t("header.help")}</span>
              </button>

              <nav className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-white/80">
                {LEGAL_ORDER.map((key) => (
                  <a
                    key={key}
                    href={LEGAL_LINKS[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white underline-offset-2 hover:underline"
                  >
                    {tc(`legal.${key}`)}
                  </a>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </main>

      {/* ── FOOTER ── */}
      <footer className="hidden md:flex relative z-20 bg-[var(--header-bg)] text-white/70 px-5 py-2 lg:px-6 flex-wrap items-center justify-between border-t border-white/10 gap-x-4 gap-y-1 text-[10px]">
        <div className="flex items-center gap-2.5">
          <img
            src="/vivalux-logo.png"
            alt="VivaLux Tour Manager"
            className="max-w-[56px] h-auto"
          />

          <span className="font-serif tracking-widest text-white text-[10px]">
            VIVALUX
          </span>

          <span className="text-white/30">|</span>

          <span className="text-white/60">Tour Manager</span>
        </div>

        <p className="text-[10px] text-white/50 italic font-serif">
          {t("footer.tagline")}
        </p>

        <nav className="flex items-center gap-2.5 text-[9px] uppercase tracking-wider text-white/60 whitespace-nowrap">
          {LEGAL_ORDER.map((key, i) => (
            <span key={key} className="flex items-center gap-2.5">
              {i > 0 && <span aria-hidden>·</span>}
              <a
                href={LEGAL_LINKS[key]}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                {tc(`legal.${key}`)}
              </a>
            </span>
          ))}
        </nav>
      </footer>

      {/* ── MODALES ── */}
      {helpOpen && (
        <SupportModal initialEmail={email} onClose={() => setHelpOpen(false)} />
      )}

      {forgotOpen && (
        <ForgotPasswordModal
          initialEmail={email}
          onClose={() => setForgotOpen(false)}
        />
      )}

      {isRecovery && <ResetPasswordModal />}
    </div>
  );
}