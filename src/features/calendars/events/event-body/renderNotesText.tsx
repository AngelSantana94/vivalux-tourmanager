// **texto** se muestra en negrita (sin los asteriscos). Solo crea elementos de
// React, nunca HTML, así que no hay riesgo de inyección.
export function renderNotesText(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.length > 4 && part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}
