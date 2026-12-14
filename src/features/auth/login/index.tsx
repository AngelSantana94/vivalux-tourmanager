import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../AuthContext";
import LanguageSwitcher from "../../../shared/ui/LanguageSwitcher";
import { HAD_EXPIRED_LINK, type Mode } from "./constants";
import { useLoginForm } from "./useLoginForm";
import { useSignupForm } from "./useSignupForm";
import LoginHeader from "./LoginHeader";
import LoginFooter from "./LoginFooter";
import HeroPanel, { MobileBackground } from "./HeroPanel";
import LoginTabs from "./LoginTabs";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";
import GoogleSection from "./GoogleSection";
import MobileLinks from "./MobileLinks";
import SupportModal from "./SupportModal";
import ForgotPasswordModal from "./ForgotPasswordModal";
import ResetPasswordModal from "./ResetPasswordModal";

export default function LoginPage() {
  const { t } = useTranslation("login");
  const { signInWithGoogle, isRecovery } = useAuth();

  const [mode, setMode] = useState<Mode>("login");

  // ── Modales ──
  const [helpOpen, setHelpOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [linkExpired, setLinkExpired] = useState(HAD_EXPIRED_LINK);

  // ── Estado compartido por los formularios ──
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // El estado de cada formulario vive aquí para no perder lo escrito al
  // cambiar de pestaña.
  const login = useLoginForm({ setError, setLoading });
  const signup = useSignupForm({ setError, setLoading });

  // Limpia de la URL el error del enlace caducado.
  useEffect(() => {
    if (HAD_EXPIRED_LINK) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    signup.setSignupSentTo(null);
  }

  function openForgot() {
    setLinkExpired(false);
    setForgotOpen(true);
  }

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
      <LoginHeader onHelp={() => setHelpOpen(true)} />

      {/* ── CONTENIDO ── */}
      <main className="relative flex-1 flex flex-col lg:flex-row min-h-0">
        <MobileBackground />
        <HeroPanel />

        {/* ── FORMULARIO ── */}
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

              <LoginTabs mode={mode} onChange={switchMode} />

              {mode === "login" ? (
                <LoginForm
                  form={login}
                  error={error}
                  loading={loading}
                  googleLoading={googleLoading}
                  onForgot={openForgot}
                />
              ) : (
                <SignupForm
                  form={signup}
                  error={error}
                  loading={loading}
                  googleLoading={googleLoading}
                />
              )}

              <GoogleSection
                disabled={loading || googleLoading}
                loading={googleLoading}
                onClick={handleGoogleLogin}
              />
            </div>

            <MobileLinks onHelp={() => setHelpOpen(true)} />
          </div>
        </div>
      </main>

      <LoginFooter />

      {/* ── MODALES ── */}
      {helpOpen && (
        <SupportModal
          initialEmail={login.email}
          onClose={() => setHelpOpen(false)}
        />
      )}

      {forgotOpen && (
        <ForgotPasswordModal
          initialEmail={login.email}
          onClose={() => setForgotOpen(false)}
        />
      )}

      {isRecovery && <ResetPasswordModal />}
    </div>
  );
}
