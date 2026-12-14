// Pares de funciones puras: la misma función en el original y en el refactor, con las mismas entradas.
// Rutas relativas a la carpeta `src` de cada proyecto. `exporta` = nombre exportado (igual en los dos
// salvo que pongas { a, b }). Añade aquí más pares: facturación, periodos, fechas...
const it = (id, name, tours = 0) => ({ id, name, tours });
const nombres = ["Walking Tours", "Walkingtours", "walking tour", "Franci", "Francini", "Frnaci", "Bespoke", "Visolume", "Club 60", "", "  ", "0", "Ångström"];
const ciudades = ["Brujas", "brugge", "Gent", "Gante y Brujas", "Gent - Brugge", "Brujas0", "Bruselas AM", "Brujas desde Bruselas", "Brujas (Opcional Malinas -Lovaina)", "Mechelen", "", null, undefined, "  ", "Amberes+Lovaina"];
const colores = ["#ABCDEF", "#abcdef", "#ABCDE", "rojo", "", null, undefined];

export const PARES = [
  {
    nombre: "Directorio: pairKey",
    a: ["Directory/DirectoryUtils.ts", "pairKey"], b: ["features/directory/directoryUtils.ts", "pairKey"],
    entradas: [["a", "b"], ["b", "a"], ["x", "x"], ["", "z"]],
  },
  {
    nombre: "Directorio: errorMessage",
    a: ["Directory/DirectoryUtils.ts", "errorMessage"], b: ["features/directory/directoryUtils.ts", "errorMessage"],
    entradas: [[new Error("fallo")], ["texto"], [null], [undefined], [{ message: "x" }]],
  },
  {
    nombre: "Directorio: findSimilarIds",
    a: ["Directory/DirectoryUtils.ts", "findSimilarIds"], b: ["features/directory/directoryUtils.ts", "findSimilarIds"],
    entradas: [
      [nombres.map((n, i) => it(`id${i}`, n)), new Set()],
      [nombres.map((n, i) => it(`id${i}`, n)), new Set(["id0|id1", "id3|id4"])],
      [[], new Set()],
      [[it("1", "Franci"), it("2", "Francini")], new Set(["1|2"])],
    ],
  },
  ...["providerColor", "hasAgendaColors", "validGradient", "gradientCss", "isVivaluxProvider", "isBruselasSheet"].map((fn) => ({
    nombre: `Colores de proveedor: ${fn}`,
    a: ["Calendars/ProviderColors.ts", fn], b: ["shared/domain/tours/providerColors.ts", fn],
    entradas:
      fn === "providerColor" ? [...["p1", "p2", null, undefined, "x".repeat(40), "5f1f3d2e-0000-4000-8000-000000000000"].flatMap((id) => colores.map((c) => [id, c]))]
      : fn === "validGradient" ? [[["#AAAAAA", "#BBBBBB"]], [["#AAAAAA"]], [["#AAAAAA", "#BBBBBB", "#CCCCCC", "#DDDDDD"]], [["x", "#BBBBBB"]], [null], ["#AAAAAA"]]
      : fn === "gradientCss" ? [[["#AAAAAA", "#BBBBBB"]], [["#AAAAAA", "#BBBBBB"], 45], [["#AAAAAA", "#BBBBBB", "#CCCCCC"], 0]]
      : fn === "isBruselasSheet" ? [["bruselas"], ["Bruselas "], ["brujas"], [null], [undefined], [""]]
      : ["Bespoke", "bespoke ", "BESPOKE", "Vivalux", "VIVALUX", "Viva Lux", "Otro", "", null, undefined].map((n) => [n]),
  })),
  {
    nombre: "Colores de proveedor: providerCardStyle",
    a: ["Calendars/ProviderColors.ts", "providerCardStyle"], b: ["shared/domain/tours/providerColors.ts", "providerCardStyle"],
    entradas: ["Bespoke", "Vivalux", "Otro", null].flatMap((n) =>
      [null, "bruselas", "brujas"].flatMap((s) => [null, ["#AAAAAA", "#BBBBBB"]].map((g) => [n, "#123456", s, g]))),
  },
  // Facturación: ajusta la ruta del refactor si tu módulo se llama distinto.
  ...["canonCity", "cityKeys", "normalize", "parseInvoiceFlag", "cityLabel"].map((fn) => ({
    nombre: `Facturación: ${fn}`,
    a: ["Billing/BillingRules.ts", fn], b: ["shared/domain/billing/index.ts", fn],
    entradas: fn === "parseInvoiceFlag"
      ? ["Sí", "si", "Factura", "x", "No", "Efectivo", "cash", "", "-", null, undefined, "cobra al guía", "probablemente factura"].map((v) => [v])
      : fn === "cityLabel" ? ["brujas", "gante", "xyz", "", "amberes"].map((v) => [v])
      : ciudades.map((v) => [v]),
  })),
];
