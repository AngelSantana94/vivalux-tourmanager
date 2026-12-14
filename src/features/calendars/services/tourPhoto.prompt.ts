// Prompt y esquema de respuesta que se envían a Gemini.

export const PHOTO_PROMPT = `
Eres un extractor de datos de tablas de tours turísticos. Recibes una captura de una tabla, con o sin fila de cabecera.

COLUMNAS CONOCIDAS (identifícalas por su CONTENIDO, nunca por su posición; pueden venir en otro orden o faltar):
- tour_type: nombre del tour en texto, p. ej. "GRAN TOUR", "CORAZON 10", "3 MARAVILLAS II", "HOLA EUROPA B", "DIVINA".
- service_id: código con forma dígitos-guion-dígitos, p. ej. "12465-82", "12019-1700".
- guide: nombre de persona (guía / tour leader) o correo. Es texto con nombres propios, no un código ni un número.
- phone: teléfono de contacto, empieza con prefijo de país (p. ej. "34 624112912", "49 15773883684"). Puede venir vacío o como "-".
- date: fecha en formato día/mes/año (D/M/YYYY). Conviértela a YYYY-MM-DD.

REGLAS:
1. Devuelve UNA entrada por fila de datos, en el orden visual de la imagen. No omitas una fila porque le falten celdas: devuélvela con esos campos en null.
2. Si el texto de la fila está TACHADO (línea cruzando el texto) o la fila tiene fondo gris con texto tachado, pon cancelled=true. Si no, false. También para filas con "CXL" o "FUSIONADO" tachadas.
3. No inventes ni corrijas datos. Si un campo está vacío, es "-" o no existe esa columna, devuelve null.
4. column_order: lista, de izquierda a derecha, qué campo conocido hay en cada columna de la imagen. Si una columna no es ninguna de las conocidas, pon "unknown".
5. unknown_columns: por cada columna que NO corresponda a las conocidas, indica su posición (empezando en 1), una descripción corta de qué parece contener y hasta 3 valores de ejemplo. NO extraigas sus datos en las filas.
6. Ignora cabeceras repetidas, pies de página o ruido que no sea una fila de tour.
7. Una fila puede tener guide y phone vacíos (es normal). NUNCA copies en guide el tipo de tour, el ID, la fecha ni el teléfono.
`;

export const PHOTO_SCHEMA = {
  type: "OBJECT",
  properties: {
    column_order: { type: "ARRAY", items: { type: "STRING" } },
    unknown_columns: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          position: { type: "INTEGER" },
          description: { type: "STRING" },
          sample_values: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["position", "description", "sample_values"],
      },
    },
    rows: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          tour_type: { type: "STRING", nullable: true },
          service_id: { type: "STRING", nullable: true },
          guide: { type: "STRING", nullable: true },
          phone: { type: "STRING", nullable: true },
          date: { type: "STRING", nullable: true },
          cancelled: { type: "BOOLEAN" },
        },
        required: ["cancelled"],
      },
    },
  },
  required: ["column_order", "unknown_columns", "rows"],
};
