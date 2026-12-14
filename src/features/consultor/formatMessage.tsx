import WhatsAppIcon from "../../shared/ui/WhatsAppIcon";
import { normalizeWhatsAppPhone } from "../../shared/utils/phone";

// Texto de los mensajes de Mila: **negrita** y teléfonos con botón de WhatsApp.

// Descarta lo que parece teléfono pero es una fecha o una hora.
function isPhoneCandidate(value: string): boolean {
  const trimmed = value.trim();
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(trimmed)) return false;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function renderTextWithPhones(text: string, keyPrefix: string) {
  const phoneRegex = /(\+?\d[\d\s().-]{7,}\d)/g;
  const parts = text.split(phoneRegex);

  return parts.map((part, index) => {
    if (!part || !isPhoneCandidate(part)) {
      return <span key={`${keyPrefix}-text-${index}`}>{part}</span>;
    }
    const digits = normalizeWhatsAppPhone(part);
    return (
      <span
        key={`${keyPrefix}-phone-${index}`}
        className="inline-flex items-center gap-1.5 align-middle max-w-full"
      >
        <span>{part}</span>
        <a
          href={`https://wa.me/${digits}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir WhatsApp con ${part}`}
          title={`Abrir WhatsApp con ${part}`}
          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#25D366] text-white shadow-sm hover:brightness-95 active:scale-95 transition-all"
        >
          <WhatsAppIcon size={15} />
        </a>
      </span>
    );
  });
}

export function formatMessage(text: string) {
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  return boldParts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i}>
          {renderTextWithPhones(part.slice(2, -2), `bold-${i}`)}
        </strong>
      );
    }
    const lines = part.split("\n");
    return lines.map((line, j) => (
      <span key={`${i}-${j}`}>
        {renderTextWithPhones(line, `${i}-${j}`)}
        {j < lines.length - 1 && <br />}
      </span>
    ));
  });
}
