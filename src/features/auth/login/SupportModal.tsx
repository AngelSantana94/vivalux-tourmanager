import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Mail,
  User as UserIcon,
  ArrowRight,
  CheckCircle2,
  Phone,
  Plus,
  X,
} from "lucide-react";
import {
  EMAIL_RE,
  MAX_FILES,
  MAX_TOTAL_BYTES,
  SUPPORT_ENDPOINT,
  PRIMARY_BUTTON_CLASS,
  TEXTAREA_CLASS,
} from "./constants";
import IconInput from "./IconInput";
import ModalShell from "./ModalShell";
import ModalHeading from "./ModalHeading";
import ErrorBox from "./ErrorBox";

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

export default function SupportModal({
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
