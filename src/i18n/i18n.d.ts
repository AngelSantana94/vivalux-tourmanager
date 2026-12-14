import "i18next";
import type common from "./es/common.json";
import type login from "./es/login.json";
import type availability from "./es/availability.json";
import type billing from "./es/billing.json";
import type sidebar from "./es/sidebar.json";
import type navbar from "./es/navbar.json";
import type mobileMenu from "./es/mobileMenu.json";
import type profileMenu from "./es/profileMenu.json";
import type calendarHeader from "./es/calendarHeader.json";
import type boardWeek from "./es/boardWeek.json";
import type eventBody from "./es/eventBody.json";
import type boardMonth from "./es/boardMonth.json";
import type boardDay from "./es/boardDay.json";
import type support from "./es/support.json";

// El español es la fuente de verdad: las claves de t("...") se comprueban
// contra estos JSON. Al añadir un namespace nuevo, regístralo aquí también.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof common;
      login: typeof login;
      availability: typeof availability;
      billing: typeof billing;
      sidebar: typeof sidebar;
      navbar: typeof navbar;
      mobileMenu: typeof mobileMenu;
      profileMenu: typeof profileMenu;
      calendarHeader: typeof calendarHeader;
      boardWeek: typeof boardWeek;
      eventBody: typeof eventBody;
      boardMonth: typeof boardMonth;
      boardDay: typeof boardDay;
      support: typeof support;
    };
  }
}