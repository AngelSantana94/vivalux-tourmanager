import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import esCommon from "./es/common.json";
import esLogin from "./es/login.json";
import enCommon from "./en/common.json";
import enLogin from "./en/login.json";
import nlCommon from "./nl/common.json";
import nlLogin from "./nl/login.json";

import esAvailability from "./es/availability.json";
import enAvailability from "./en/availability.json";
import nlAvailability from "./nl/availability.json";

import esBilling from "./es/billing.json";
import enBilling from "./en/billing.json";
import nlBilling from "./nl/billing.json";

import esSidebar from "./es/sidebar.json";
import enSidebar from "./en/sidebar.json";
import nlSidebar from "./nl/sidebar.json";

import esNavbar from "./es/navbar.json";
import enNavbar from "./en/navbar.json";
import nlNavbar from "./nl/navbar.json";

import esMobileMenu from "./es/mobileMenu.json";
import enMobileMenu from "./en/mobileMenu.json";
import nlMobileMenu from "./nl/mobileMenu.json";

import esProfileMenu from "./es/profileMenu.json";
import enProfileMenu from "./en/profileMenu.json";
import nlProfileMenu from "./nl/profileMenu.json";

import esCalendarHeader from "./es/calendarHeader.json";
import enCalendarHeader from "./en/calendarHeader.json";
import nlCalendarHeader from "./nl/calendarHeader.json";

import esBoardWeek from "./es/boardWeek.json";
import enBoardWeek from "./en/boardWeek.json";
import nlBoardWeek from "./nl/boardWeek.json";

import esEventBody from "./es/eventBody.json";
import enEventBody from "./en/eventBody.json";
import nlEventBody from "./nl/eventBody.json";

import esBoardMonth from "./es/boardMonth.json";
import enBoardMonth from "./en/boardMonth.json";
import nlBoardMonth from "./nl/boardMonth.json";

import esBoardDay from "./es/boardDay.json";
import enBoardDay from "./en/boardDay.json";
import nlBoardDay from "./nl/boardDay.json";

import esSupport from "./es/support.json";
import enSupport from "./en/support.json";
import nlSupport from "./nl/support.json";

// Idiomas que ofrece el selector. El nombre de cada uno se muestra SIEMPRE en
// su propio idioma (no se traduce), como es habitual en los selectores.
export const SUPPORTED_LANGUAGES = [
  { code: "es", label: "Español" },
  { code: "en", label: "English" },
  { code: "nl", label: "Nederlands" },
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];

// Cada área de la app es un "namespace" (un JSON por idioma). Al añadir un
// namespace nuevo: crea su JSON en es/en/nl, impórtalo aquí, añádelo a `ns`
// y regístralo también en i18next.d.ts.
// Si a un idioma le falta una clave, i18next cae a español.
const resources = {
  es: {
    common: esCommon,
    login: esLogin,
    availability: esAvailability,
    billing: esBilling,
    sidebar: esSidebar,
    navbar: esNavbar,
    mobileMenu: esMobileMenu,
    profileMenu: esProfileMenu,
    calendarHeader: esCalendarHeader,
    boardWeek: esBoardWeek,
    eventBody: esEventBody,
    boardMonth: esBoardMonth,
    boardDay: esBoardDay,
    support: esSupport,
  },
  en: {
    common: enCommon,
    login: enLogin,
    availability: enAvailability,
    billing: enBilling,
    sidebar: enSidebar,
    navbar: enNavbar,
    mobileMenu: enMobileMenu,
    profileMenu: enProfileMenu,
    calendarHeader: enCalendarHeader,
    boardWeek: enBoardWeek,
    eventBody: enEventBody,
    boardMonth: enBoardMonth,
    boardDay: enBoardDay,
    support: enSupport,
  },
  nl: {
    common: nlCommon,
    login: nlLogin,
    availability: nlAvailability,
    billing: nlBilling,
    sidebar: nlSidebar,
    navbar: nlNavbar,
    mobileMenu: nlMobileMenu,
    profileMenu: nlProfileMenu,
    calendarHeader: nlCalendarHeader,
    boardWeek: nlBoardWeek,
    eventBody: nlEventBody,
    boardMonth: nlBoardMonth,
    boardDay: nlBoardDay,
    support: nlSupport,
  },
};

// Mantiene <html lang="..."> al día (accesibilidad y traductores del navegador).
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng.slice(0, 2);
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: SUPPORTED_LANGUAGES.map((l) => l.code),
    fallbackLng: "es",
    load: "languageOnly", // "es-ES" → "es", "en-US" → "en"
    defaultNS: "common",
    ns: [
      "common",
      "login",
      "availability",
      "billing",
      "sidebar",
      "navbar",
      "mobileMenu",
      "profileMenu",
      "calendarHeader",
      "boardWeek",
      "eventBody",
      "boardMonth",
      "boardDay",
      "support",
    ],
    interpolation: { escapeValue: false }, // React ya escapa
    detection: {
      // 1) el idioma que la persona eligió (guardado), 2) el del navegador.
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "lang",
      caches: ["localStorage"],
    },
  });

export default i18n;