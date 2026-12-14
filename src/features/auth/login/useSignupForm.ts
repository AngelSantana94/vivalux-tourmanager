import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../AuthContext";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "../../../i18n";
import { EMAIL_RE, MIN_PASSWORD } from "./constants";

interface Options {
  setError: (message: string | null) => void;
  setLoading: (value: boolean) => void;
}

// Estado y envío del formulario de crear cuenta.
export function useSignupForm({ setError, setLoading }: Options) {
  const { t, i18n } = useTranslation("login");
  const { signUp } = useAuth();

  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [showSignupPass, setShowSignupPass] = useState(false);
  // Email al que se envió la confirmación (se muestra para detectar typos)
  const [signupSentTo, setSignupSentTo] = useState<string | null>(null);

  const submit = async () => {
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

  return {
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
    setSignupSentTo,
    submit,
  };
}

export type SignupFormState = ReturnType<typeof useSignupForm>;
