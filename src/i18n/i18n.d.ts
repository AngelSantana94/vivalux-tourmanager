import "i18next";
import type common from "./es/common.json";
import type login from "./es/login.json";
import type availability from "./es/availability.json";
import type billing from "./es/billing.json";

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
    };
  }
}
