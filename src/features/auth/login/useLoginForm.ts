import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../AuthContext";

interface Options {
  setError: (message: string | null) => void;
  setLoading: (value: boolean) => void;
}

// Estado y envío del formulario de inicio de sesión.
export function useLoginForm({ setError, setLoading }: Options) {
  const { t } = useTranslation("login");
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const submit = async () => {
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

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPass,
    setShowPass,
    rememberMe,
    setRememberMe,
    submit,
  };
}

export type LoginFormState = ReturnType<typeof useLoginForm>;
