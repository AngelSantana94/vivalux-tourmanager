import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import type { User, Session } from "@supabase/supabase-js";

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: "admin" | "guide";
  avatar_url: string | null;
  created_at: string;
}

// Los 3 idiomas de la webapp. Se guarda en el metadata del usuario al
// registrarse, y el Send Email Hook (edge function) lo lee para elegir la
// plantilla del correo de confirmación. Si el registro es previo a esto, o
// no llegó por alguna razón, el hook usa "es" por defecto.
export type AppLanguage = "es" | "nl" | "en";

export interface SignUpResult {
  error: string | null;
  needsEmailConfirmation: boolean;
}

// Resultado de pedir el enlace de recuperación. "not_found" = el email no
// tiene cuenta (se traduce en la UI mediante el diccionario).
export type PasswordResetStatus =
  | "sent"
  | "not_found"
  | "rate_limited"
  | "error";

export interface UpdatePasswordResult {
  error: string | null;
  code: string | null;
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  /** true mientras el guía llega desde el enlace del email de recuperación
   *  y todavía no ha elegido su nueva contraseña. */
  isRecovery: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<string | null>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    language: AppLanguage,
  ) => Promise<SignUpResult>;
  requestPasswordReset: (email: string) => Promise<PasswordResetStatus>;
  updatePassword: (newPassword: string) => Promise<UpdatePasswordResult>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const signInWithGoogle = async (): Promise<string | null> => {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin,
    },
  });

  if (error) return error.message;

  return null;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRecovery, setIsRecovery] = useState(false);

  async function loadProfile(userId: string, currentUser?: User) {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Error cargando perfil:", error.message);
      setProfile(null);
      return;
    }

    let loadedProfile = data as Profile;

    // Foto proporcionada por Google
    const googleAvatar =
      currentUser?.user_metadata?.avatar_url ??
      currentUser?.user_metadata?.picture ??
      null;

    // Si Google tiene foto y nuestro perfil todavía no tiene avatar,
    // guardamos la foto en profiles.avatar_url.
    if (googleAvatar && !loadedProfile.avatar_url) {
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: googleAvatar })
        .eq("id", userId)
        .select()
        .single();

      if (updateError) {
        console.error("Error guardando avatar de Google:", updateError.message);
      } else if (updatedProfile) {
        loadedProfile = updatedProfile as Profile;
      }
    }

    setProfile(loadedProfile);
  }

  useEffect(() => {
    // onAuthStateChange gestiona la carga inicial (INITIAL_SESSION) y los cambios de estado.
    // IMPORTANTE: el callback debe ser SÍNCRONO. Si hacemos await de otra llamada a Supabase
    // aquí dentro, se puede quedar bloqueado esperando el lock interno de auth
    // (el mismo "lock:sb-...-auth-token"), dejando loading en true para siempre.
    // Por eso cualquier llamada adicional se difiere con setTimeout(..., 0).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      // El enlace del email de recuperación crea una sesión real, pero el
      // guía aún debe elegir su nueva contraseña antes de entrar a la app.
      if (event === "PASSWORD_RECOVERY") setIsRecovery(true);

      setSession(currentSession);
      const currentUser = currentSession?.user ?? null;
      setUser(currentUser);

      if (currentUser) {
        setTimeout(() => {
          loadProfile(currentUser.id, currentUser).finally(() =>
            setLoading(false),
          );
        }, 0);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (
    email: string,
    password: string,
  ): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) return error.message;
    return null;
  };

  // El nombre y el idioma viajan como metadata (options.data). El nombre lo
  // lee el trigger de la BD (link_or_create_guide_on_signup); el idioma lo
  // lee el Send Email Hook (edge function auth-send-email) para elegir la
  // plantilla del correo de confirmación. Ninguno de los dos tiene relación
  // con columnas de tabla, son metadata libre de Supabase Auth.
  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    language: AppLanguage,
  ): Promise<SignUpResult> => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, preferred_language: language } },
    });
    if (error) return { error: error.message, needsEmailConfirmation: false };
    // Si el proyecto exige confirmar el email, signUp no devuelve sesión
    // todavía — hay que avisar al guía de que revise su correo.
    return { error: null, needsEmailConfirmation: !data.session };
  };

  // 1) Comprueba (RPC check_email_registered) que el email tiene cuenta.
  // 2) Si existe, Supabase dispara el Send Email Hook con tipo "recovery" y la
  //    misma edge function envía el correo en el idioma del guía.
  const requestPasswordReset = async (
    email: string,
  ): Promise<PasswordResetStatus> => {
    const clean = email.trim();

    const { data: exists, error: rpcError } = await supabase.rpc(
      "check_email_registered",
      { p_email: clean },
    );
    if (rpcError) {
      console.error("Error comprobando email:", rpcError.message);
      return "error";
    }
    if (!exists) return "not_found";

    const { error } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: window.location.origin,
    });
    if (error) {
      return error.status === 429 ? "rate_limited" : "error";
    }
    return "sent";
  };

  // Se usa desde el modal "Nueva contraseña" (sesión de recuperación activa).
  // Al terminar, el guía queda dentro de la app con su nueva contraseña.
  const updatePassword = async (
    newPassword: string,
  ): Promise<UpdatePasswordResult> => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return {
        error: error.message,
        code: (error as { code?: string }).code ?? null,
      };
    }
    setIsRecovery(false);
    return { error: null, code: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setSession(null);
    setIsRecovery(false);
  };

  // Mientras el guía está recuperando la contraseña la app lo trata como
  // "sin sesión" (así ProtectedRoute muestra el login con el modal encima),
  // pero la sesión real sigue viva por dentro para poder llamar a updateUser.
  const value: AuthContextValue = {
    user: isRecovery ? null : user,
    profile: isRecovery ? null : profile,
    session: isRecovery ? null : session,
    loading,
    isRecovery,
    signIn,
    signUp,
    signOut,
    signInWithGoogle,
    requestPasswordReset,
    updatePassword,
    isAdmin: !isRecovery && profile?.role === "admin",
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
