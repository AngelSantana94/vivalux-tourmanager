import { Webhook } from "npm:standardwebhooks@1.0.0";

// =============================================================================
// send-email-auth-guide — Send Email Hook de Supabase Auth
//
// Gestiona dos correos, en es / nl / en según user_metadata.preferred_language:
//   - signup   → confirmación de cuenta (bienvenida)
//   - recovery → restablecer contraseña
// Cualquier otro tipo de correo usa la plantilla de signup (comportamiento
// anterior).
// =============================================================================

type AppLanguage = "es" | "nl" | "en";

type EmailActionType =
  | "signup"
  | "recovery"
  | "invite"
  | "magiclink"
  | "email_change"
  | "email_change_new"
  | "reauthentication";

interface HookPayload {
  user: {
    id: string;
    email: string;
    user_metadata?: Record<string, unknown>;
  };

  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type: EmailActionType;
    site_url: string;

    token_new?: string;
    token_hash_new?: string;
  };
}

interface EmailContent {
  subject: string;
  html: (url: string, userName: string | null, userEmail: string) => string;
}

// =============================================================================
// VIVALUX BRAND
// =============================================================================

const VIVALUX_GREEN = "#003D2F";
const VIVALUX_GREEN_DARK = "#002B22";
const VIVALUX_GOLD = "#D8B65A";
const VIVALUX_GOLD_LIGHT = "#E8CF83";
const VIVALUX_CREAM = "#F7F5EE";
const VIVALUX_TEXT = "#17352E";
const VIVALUX_MUTED = "#60716C";

// URL pública directa del logotipo en tu Storage de Supabase
const VIVALUX_LOGO_URL =
  "https://jaxkgotbstcvbqhpbnnl.supabase.co/storage/v1/object/public/tour-photos/assets/vivalux-logo.png";

// =============================================================================
// SEGURIDAD HTML Y NOMBRES
// =============================================================================

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getUserName(
  metadata: Record<string, unknown> | undefined,
): string | null {
  const possibleName = metadata?.full_name ?? metadata?.name ??
    metadata?.display_name;

  if (typeof possibleName !== "string") return null;
  const cleanName = possibleName.trim();
  return cleanName || null;
}

function firstName(userName: string | null): string | null {
  if (!userName) return null;
  return escapeHtml(userName.split(" ")[0]);
}

// =============================================================================
// LAYOUT PRINCIPAL HTML
// =============================================================================

function baseLayout(opts: {
  lang: AppLanguage;
  title: string;
  eyebrow: string;
  greeting: string;
  body: string;
  welcomeBoxTitle: string;
  welcomeBoxBody: string;
  buttonLabel: string;
  confirmUrl: string;
  fallbackText: string;
  footer: string;
}): string {
  return `
<!DOCTYPE html>
<html lang="${opts.lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>${opts.title}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-wrapper { padding: 16px !important; }
      .email-card { border-radius: 18px !important; }
      .email-header { padding: 28px 24px !important; }
      .email-content { padding: 32px 24px !important; }
      .email-title { font-size: 27px !important; line-height: 1.2 !important; }
      .welcome-box { padding: 18px !important; }
      .email-button { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
      .email-footer { padding: 24px !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; background:${VIVALUX_CREAM}; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; color:${VIVALUX_TEXT};">
  <div class="email-wrapper" style="width:100%; box-sizing:border-box; padding:40px 16px; background:${VIVALUX_CREAM};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; margin:0 auto;">
      <tr>
        <td>
          <table class="email-card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff; border-radius:22px; overflow:hidden; box-shadow:0 12px 40px rgba(0,61,47,0.10);">
            <!-- HEADER -->
            <tr>
              <td class="email-header" style="padding:30px 38px 28px; background:${VIVALUX_GREEN}; border-bottom:1px solid rgba(216,182,90,0.35);">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <img src="${VIVALUX_LOGO_URL}" alt="VivaLux" width="150" style="display:block; width:150px; max-width:100%; height:auto; border:0; outline:none; text-decoration:none;" />
                    </td>
                    <td align="right" valign="middle" style="color:${VIVALUX_GOLD_LIGHT}; font-size:11px; font-weight:600; letter-spacing:1.5px; text-transform:uppercase;">
                      Tour Manager
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- GOLD LINE -->
            <tr>
              <td style="height:3px; line-height:3px; font-size:3px; background:${VIVALUX_GOLD};">&nbsp;</td>
            </tr>
            <!-- CONTENT -->
            <tr>
              <td class="email-content" style="padding:42px 42px 38px; background:#ffffff;">
                <div style="margin-bottom:12px; color:${VIVALUX_GOLD}; font-size:11px; line-height:1.4; font-weight:800; letter-spacing:2.2px; text-transform:uppercase;">
                  ${opts.eyebrow}
                </div>
                <h1 class="email-title" style="margin:0 0 18px; color:${VIVALUX_GREEN}; font-family:Georgia,'Times New Roman',serif; font-size:32px; line-height:1.2; font-weight:500; letter-spacing:-0.4px;">
                  ${opts.greeting}
                </h1>
                <p style="margin:0 0 26px; color:${VIVALUX_MUTED}; font-size:15px; line-height:1.75;">
                  ${opts.body}
                </p>

                <!-- WELCOME BOX -->
                <table class="welcome-box" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 30px; background:#F2F6F2; border:1px solid #E2EBE5; border-radius:14px;">
                  <tr>
                    <td class="welcome-box" style="padding:21px 22px;">
                      <div style="margin-bottom:7px; color:${VIVALUX_GREEN}; font-size:14px; line-height:1.4; font-weight:800;">
                        ${opts.welcomeBoxTitle}
                      </div>
                      <div style="color:${VIVALUX_MUTED}; font-size:13px; line-height:1.65;">
                        ${opts.welcomeBoxBody}
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- BUTTON -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
                  <tr>
                    <td>
                      <a class="email-button" href="${opts.confirmUrl}" style="display:inline-block; background:${VIVALUX_GREEN}; color:#ffffff; text-decoration:none; font-size:14px; line-height:1; font-weight:700; padding:16px 28px; border-radius:10px; letter-spacing:0.1px; box-shadow:0 5px 14px rgba(0,61,47,0.16);">
                        ${opts.buttonLabel} &nbsp;&nbsp;→
                      </a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 24px; color:#87938F; font-size:11px; line-height:1.65;">
                  ${opts.fallbackText}
                </p>
                <div style="height:1px; background:#E7EBE8; margin:0 0 22px;"></div>
                <p style="margin:0; color:#8A9691; font-size:11px; line-height:1.6;">
                  ${opts.footer}
                </p>
              </td>
            </tr>
            <!-- FOOTER -->
            <tr>
              <td class="email-footer" style="padding:24px 38px; background:${VIVALUX_GREEN_DARK}; text-align:center;">
                <div style="margin-bottom:7px; color:${VIVALUX_GOLD}; font-family:Georgia,'Times New Roman',serif; font-size:15px; font-style:italic;">
                  Belgium, beautifully experienced.
                </div>
                <div style="color:rgba(255,255,255,0.48); font-size:10px; line-height:1.5;">
                  © VivaLux · Tour Manager
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>
  `;
}

// =============================================================================
// PLANTILLAS: CONFIRMACIÓN DE CUENTA (signup)
// =============================================================================

const SIGNUP_TEMPLATES: Record<AppLanguage, EmailContent> = {
  es: {
    subject: "Bienvenido a VivaLux — confirma tu cuenta",
    html: (url, userName) => {
      const safeName = firstName(userName) ?? "guía";
      return baseLayout({
        lang: "es",
        title: "Bienvenido a VivaLux",
        eyebrow: "Bienvenido a VivaLux",
        greeting: `Bienvenido, ${safeName}`,
        body:
          "Nos alegra darte la bienvenida a VivaLux. Tu cuenta de guía ya está lista para comenzar a formar parte de nuestra plataforma y gestionar tus tours desde un mismo lugar.",
        welcomeBoxTitle: "Un nuevo espacio para tu día a día",
        welcomeBoxBody:
          "Desde Tour Manager podrás consultar tus tours, horarios, información de cada servicio y las actualizaciones que necesites, de forma sencilla y organizada.",
        buttonLabel: "Activar mi cuenta",
        confirmUrl: url,
        fallbackText:
          "Si el botón no funciona, puedes copiar y pegar el enlace de confirmación en tu navegador.",
        footer:
          "Por seguridad, este enlace es personal y solo debe utilizarse para activar tu cuenta. Si no has solicitado este registro, puedes ignorar este correo con tranquilidad.",
      });
    },
  },
  nl: {
    subject: "Welkom bij VivaLux — bevestig je account",
    html: (url, userName) => {
      const safeName = firstName(userName) ?? "gids";
      return baseLayout({
        lang: "nl",
        title: "Welkom bij VivaLux",
        eyebrow: "Welkom bij VivaLux",
        greeting: `Welkom, ${safeName}`,
        body:
          "We zijn blij je welkom te mogen heten bij VivaLux. Je gidsaccount staat klaar om deel uit te maken van ons platform en je tours vanuit één centrale omgeving te beheren.",
        welcomeBoxTitle: "Een nieuwe plek voor je dagelijkse planning",
        welcomeBoxBody:
          "Via Tour Manager kun je je tours, planning, servicegegevens en belangrijke updates eenvoudig en overzichtelijk raadplegen.",
        buttonLabel: "Mijn account activeren",
        confirmUrl: url,
        fallbackText:
          "Werkt de knop niet? Kopieer en plak dan de bevestigingslink in je browser.",
        footer:
          "Deze link is persoonlijk en dient alleen om je account te activeren. Heb je dit account niet aangevraagd, dan kun je deze e-mail gerust negeren.",
      });
    },
  },
  en: {
    subject: "Welcome to VivaLux — confirm your account",
    html: (url, userName) => {
      const safeName = firstName(userName) ?? "guide";
      return baseLayout({
        lang: "en",
        title: "Welcome to VivaLux",
        eyebrow: "Welcome to VivaLux",
        greeting: `Welcome, ${safeName}`,
        body:
          "We are delighted to welcome you to VivaLux. Your guide account is ready, giving you access to our platform and everything you need to manage your tours from one place.",
        welcomeBoxTitle: "A new space for your daily work",
        welcomeBoxBody:
          "With Tour Manager, you can easily access your tours, schedules, service information and important updates in one clear and organised environment.",
        buttonLabel: "Activate my account",
        confirmUrl: url,
        fallbackText:
          "If the button does not work, copy and paste the confirmation link into your browser.",
        footer:
          "For your security, this link is personal and should only be used to activate your account. If you did not request this account, you can safely ignore this email.",
      });
    },
  },
};

// =============================================================================
// PLANTILLAS: RESTABLECER CONTRASEÑA (recovery)
// =============================================================================

const RECOVERY_TEMPLATES: Record<AppLanguage, EmailContent> = {
  es: {
    subject: "Restablece tu contraseña de VivaLux",
    html: (url, userName) => {
      const name = firstName(userName);
      return baseLayout({
        lang: "es",
        title: "Restablece tu contraseña",
        eyebrow: "Seguridad de la cuenta",
        greeting: name ? `Hola, ${name}` : "Hola",
        body:
          "Hemos recibido una solicitud para restablecer la contraseña de tu cuenta de VivaLux Tour Manager. Pulsa el botón para elegir una nueva contraseña.",
        welcomeBoxTitle: "Enlace de un solo uso",
        welcomeBoxBody:
          "Por seguridad, este enlace caduca pasado un tiempo y solo puede utilizarse una vez. Si necesitas otro, puedes solicitarlo de nuevo desde la pantalla de inicio de sesión.",
        buttonLabel: "Cambiar mi contraseña",
        confirmUrl: url,
        fallbackText:
          "Si el botón no funciona, puedes copiar y pegar el enlace en tu navegador.",
        footer:
          "Si no has solicitado este cambio, ignora este correo: tu contraseña actual no se modificará.",
      });
    },
  },
  nl: {
    subject: "Stel je VivaLux-wachtwoord opnieuw in",
    html: (url, userName) => {
      const name = firstName(userName);
      return baseLayout({
        lang: "nl",
        title: "Stel je wachtwoord opnieuw in",
        eyebrow: "Accountbeveiliging",
        greeting: name ? `Hallo, ${name}` : "Hallo",
        body:
          "We hebben een verzoek ontvangen om het wachtwoord van je VivaLux Tour Manager-account opnieuw in te stellen. Klik op de knop om een nieuw wachtwoord te kiezen.",
        welcomeBoxTitle: "Link voor eenmalig gebruik",
        welcomeBoxBody:
          "Voor je veiligheid verloopt deze link na korte tijd en kan hij maar één keer worden gebruikt. Heb je een nieuwe nodig, vraag die dan opnieuw aan via het inlogscherm.",
        buttonLabel: "Mijn wachtwoord wijzigen",
        confirmUrl: url,
        fallbackText:
          "Werkt de knop niet? Kopieer en plak dan de link in je browser.",
        footer:
          "Heb je dit niet aangevraagd? Negeer dan deze e-mail; je huidige wachtwoord blijft ongewijzigd.",
      });
    },
  },
  en: {
    subject: "Reset your VivaLux password",
    html: (url, userName) => {
      const name = firstName(userName);
      return baseLayout({
        lang: "en",
        title: "Reset your password",
        eyebrow: "Account security",
        greeting: name ? `Hello, ${name}` : "Hello",
        body:
          "We received a request to reset the password for your VivaLux Tour Manager account. Click the button below to choose a new password.",
        welcomeBoxTitle: "One-time link",
        welcomeBoxBody:
          "For your security, this link expires after a short time and can only be used once. If you need another one, you can request it again from the sign-in screen.",
        buttonLabel: "Change my password",
        confirmUrl: url,
        fallbackText:
          "If the button does not work, copy and paste the link into your browser.",
        footer:
          "If you did not request this, you can safely ignore this email — your current password will not change.",
      });
    },
  },
};

function pickTemplates(
  action: EmailActionType,
): Record<AppLanguage, EmailContent> {
  return action === "recovery" ? RECOVERY_TEMPLATES : SIGNUP_TEMPLATES;
}

function resolveLanguage(value: unknown): AppLanguage {
  if (value === "nl") return "nl";
  if (value === "en") return "en";
  return "es";
}

// =============================================================================
// URL DE CONFIRMACIÓN OFICIAL DE SUPABASE
// =============================================================================

function buildConfirmUrl(
  emailData: HookPayload["email_data"],
  supabaseUrl: string,
): string {
  const base = supabaseUrl.replace(/\/$/, "");

  const params = new URLSearchParams({
    token: emailData.token_hash,
    type: emailData.email_action_type,
    redirect_to: emailData.redirect_to,
  });

  return `${base}/auth/v1/verify?${params.toString()}`;
}

// =============================================================================
// EDGE FUNCTION (DENO)
// =============================================================================

Deno.serve(async (req) => {
  try {
    const rawSecret = Deno.env.get("SEND_EMAIL_AUTH_GUIDE_HOOK_SECRET") ?? "";
    const hookSecret = rawSecret.replace(/^v1,/, "").replace(/^whsec_/, "");
    const resendApiKey = Deno.env.get("RESEND_API_KEY_AUTH_GUIDE") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ??
      "https://jaxkgotbstcvbqhpbnnl.supabase.co";
    const emailFrom = "VivaLux <info@vivalux.tours>";

    if (!hookSecret) {
      throw new Error("Falta el secret SEND_EMAIL_AUTH_GUIDE_HOOK_SECRET.");
    }

    if (!resendApiKey) {
      throw new Error("Falta el secret RESEND_API_KEY_AUTH_GUIDE.");
    }

    const rawBody = await req.text();
    const headers = Object.fromEntries(req.headers);

    // Verificación de firma Webhook
    const wh = new Webhook(hookSecret);
    let payload: HookPayload;

    try {
      payload = wh.verify(rawBody, headers) as HookPayload;
    } catch {
      return new Response(
        JSON.stringify({ error: "Firma inválida" }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    }

    const { user, email_data } = payload;

    if (!user?.email) {
      throw new Error(
        "El payload de Supabase no contiene un email de usuario.",
      );
    }

    const lang = resolveLanguage(user.user_metadata?.preferred_language);
    const template = pickTemplates(email_data.email_action_type)[lang];
    const userName = getUserName(user.user_metadata);

    // Construye la URL apuntando a Supabase Auth directamente
    const confirmUrl = buildConfirmUrl(email_data, supabaseUrl);

    const html = template.html(confirmUrl, userName, user.email);

    // Enviar correo vía Resend
    const sendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [user.email],
        subject: template.subject,
        html,
      }),
    });

    if (!sendRes.ok) {
      throw new Error(
        `Resend respondió ${sendRes.status}: ${await sendRes.text()}`,
      );
    }

    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-email-auth-guide error:", error);

    return new Response(
      JSON.stringify({
        error: {
          http_code: 500,
          message: error instanceof Error ? error.message : String(error),
        },
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});