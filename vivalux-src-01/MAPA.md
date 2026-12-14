# Mapa src → src-01 (actualizado tras la tanda 13)

Total de archivos de código en `src-01`: **312** (+ 39 JSON de i18n que se copian tal cual, + 3 nuevos de `support`). Las carpetas de `assets/` solo tienen un `.gitkeep`: copia ahí tus archivos reales.

## Estado de avance

Es normal que haya imports que apuntan a archivos todavía vacíos: se van resolviendo al llenar cada sección.

| Sección | Estado |
| --- | --- |
| `types/`, `lib/` | hecho |
| `features/auth` (login, legal, AuthContext) | hecho |
| `i18n` (`index.ts`, `i18n.d.ts`, 39 JSON) + `shared/ui/LanguageSwitcher` | hecho |
| `layout` (DashboardLayout, Navbar, Sidebar, MobileMenu, ProfileMenu, Assistants, useTheme, types) | hecho |
| `app/` | **hecho** (`App.tsx`, `providers.tsx`; cambio de 3 líneas en `App.tsx`, ver notas de la raíz) |
| `main.tsx`, `index.css` | **hecho** |
| `shared/domain/billing`, `shared/utils/format.ts` | hecho |
| `shared/domain/availability`, `shared/utils/date.ts` | **hecho** |
| `shared/domain/tours` (types, period, rules, mapper, adapters, providerColors, TourStatusBadge) | **hecho** (incluye `attachments.adapter` con `uploadTourAttachment` y `realtime.adapter`) |
| `shared/domain/guides` (avatares), `shared/hooks/useGuideAvatars`, `shared/ui/{LanguageFlag,CollapsibleSection}`, `shared/utils/languageNames` | **hecho** |
| `shared/` (resto de ui, hooks, utils) | pendiente (salvo LanguageSwitcher, `useIsMobile`, `WalkieTalkieIcon` y `WhatsAppIcon`) |
| `features/notifications` | hecho |
| `features/support` | hecho (con i18n es/en/nl) |
| `features/consultor` | hecho (textos en español fijo, ver pendientes) |
| `features/billing` (todo, incluido el voucher) | **hecho** |
| `features/billing/voucher` (incluido `admin/`) | **hecho** |
| `features/availability` | **hecho** |
| `features/calendars/services/{boardOrder,boardOrder.adapter,tourPhoto.*,whatsappTours.*,attachmentRequirements.adapter,readEdgeError}` + `hooks/{useSupabaseEvents,toursCache,useAttachmentRequirements}` | **hecho** |
| `features/calendars/board`: `SortableTour`, `NoGuideCorner`, `GuideCard` | **hecho** (tanda 3, parte 1 incompleta) |
| `features/calendars/board`: `CalendarHeader`, `MobileHeader`, `CalendarView`, `GuideAvailabilityPanel` | **hecho** (tanda 3, parte 3) |
| `features/calendars/board`: `BoardDay` (`day/`), `BoardWeek`, `BoardMonth` (sin `boardDates.ts`) | **hecho** (tanda 3, parte 2) |
| `features/calendars/board/month-sheet` (`MonthSheet`, 25 archivos) + `shared/ui/{ModalShell,ConfirmModal}` | **hecho** (tanda 4) |
| `features/calendars/add-tour`: `AddTourMenu`, `whatsapp/`, `photo/`, `pdf/`, `upload-document/`, `manual/` + `add-tour/{formatDay,helpers}.ts` + `services/{pdfTours,documentTours,quickCreate}.*` | **hecho** (tandas 5, 6 y 7) |
| `features/calendars/events`: `EventPage`, `EventHeader`, `GuidePickerModal`, `GuideBillingPanel`, `TourAttachments` + `shared/hooks/useIsMobile` | **hecho** (tanda 8) |
| `features/calendars/events/event-body` (28 archivos) + `services/{eventBody,guideInvite,tourBriefings}.adapter.ts` + `shared/ui/{WalkieTalkieIcon,WhatsAppIcon}` | **hecho** (tanda 9). Con esto `features/calendars` queda completo |
| `features/guides/detail` (`GuideDetailView`, 33 archivos con hooks) + `features/guides/list/{GuidesView,GuidesToolbar,useGuidesData,useGuideReorder,useMyGuideId,guideOrder}` + `guides/{types,index}` + `guides/services/{guides,guideDetail}.adapter` | **hecho** (tanda 10) |
| `features/guides/list` (resto) + `services/guideTours.adapter` | **hecho** (tanda 11; `tsc` por comprobar) |
| `features/metrics` | **hecho** (tanda 12; `tsc` por comprobar) |
| `features/directory` | **hecho** (tanda 13; `tsc` estricto sin errores con la copia de `database.types.ts` y stubs de `useAuth`/`canonCity`) |

## Candidatos a borrar (revisar al final)

Antes de borrar nada: pasar `npx knip` y confirmar que ningún archivo los importa. Mientras tanto se migran o se dejan fuera según indica la tabla.

| Archivo | Motivo | Qué hacer |
| --- | --- | --- |
| `notifications/NotificationsMobile.tsx` | El `MobileMenu` actual no monta la pestaña "Avisos" | migrado; revisar con knip y borrar si sigue sin importarse |
| `notifications/NotificationView.tsx` | La vista no está enlazada en `DashboardLayout` | migrado; revisar con knip y borrar si sigue sin importarse |
| `Calendars/CreateEventModal.tsx` | El tipo `CalendarEvent` ya está en `shared/domain/tours/types.ts` | no migrar; borrar al final |
| `Calendars/Events/AddReservationModal.tsx` | Nadie lo importa | no migrar; confirmar con knip y borrar |
| `Calendars/Events/GuideComboBox.tsx` | Nadie lo importa | no migrar; confirmar con knip y borrar |

Si al llenar otra sección aparece algo más sin uso, se añade a esta tabla.

## Reglas del nuevo esquema

1. **Una carpeta por sección dentro de `features/`.** Lo que solo usa una sección vive dentro de ella.
2. **Lo que usan 2 o más secciones va a `shared/`** (`domain/` datos y reglas, `ui/` componentes, `hooks/`, `utils/`).
3. **Máximo 3 niveles bajo `features/`**: `features/calendars/events/event-body/`.
4. **Cada sección expone un `index.ts`** y las demás solo importan de ahí. Nunca de sus entrañas.
5. **Un archivo, una responsabilidad.** Objetivo 150 a 300 líneas por componente; 500 como máximo; 800 es el límite absoluto.
6. **Las llamadas a Supabase solo viven en archivos `*.adapter.ts`** (nunca en componentes).
7. **Dependencias: `features` puede importar de `shared`, `lib` y `types`. `shared` no importa de `features`. Una feature importa de otra solo vía su `index.ts`.**
8. **Los tipos de la base de datos siempre están en `types/database.types.ts`: nunca se hace cast del cliente** (`supabase as unknown as ...`, `db as any`, RPC sin tipar). Se usa `supabase` tipado directamente. Si una tabla o función RPC falta en los tipos, se regeneran los tipos; no se esquiva con un cast. (Los `as` sobre el _resultado_ de un select con joins sí se admiten.)

## Convención de nombres

- Carpetas: minúscula, `kebab-case` (`event-body`, `add-tour`).
- Componentes: `PascalCase.tsx`. Hooks: `useXxx.ts`. Adapters: `nombre.adapter.ts`. Resto: `camelCase.ts`.
- Cuando un archivo se divide en una carpeta, el principal se llama `index.tsx`.

## Cambios a tener en cuenta

- `main.tsx` e `index.css` se quedan en la raíz de `src-01` para no tocar `index.html`.
- `App.tsx` pasa a `app/App.tsx`: ajusta el import en `main.tsx`.
- `Consultor` sale de `layout/` y pasa a ser la sección `features/consultor`.
- `login/` pasa a `features/auth/`. `TermOfService` → `TermsOfService`. `NavegationIntent` → `NavigationIntent`. `OperatorRateStable` → `OperatorRateTable`. `Draggablesuide` → `DraggableGuide`. `ProfilMenu` → `ProfileMenu`. `Metrics/AdminOverview .tsx` tenía un espacio en el nombre.
- `ActiveView` (las vistas del panel) sale de `DashboardLayout` a `layout/types.ts`: así Sidebar y MobileMenu no importan del layout y se evita el ciclo.
- La carpeta `layout/Navigation/` desaparece: Navbar, Sidebar, MobileMenu y ProfileMenu quedan junto a `DashboardLayout`.
- `DashboardLayout` usa `useAuth().isAdmin` en lugar de llamar a `fetchIsAdmin`: una sola fuente de verdad y el layout ya no depende del adapter de tours.
- La regla de qué asistente se muestra vive en `layout/Assistants.tsx`: admin → Consultor (Mila), el resto → GuideHelpWidget (Nora). Cada asistente sigue entero en su sección.
- El tema (claro / oscuro / sistema) se gestionaba en tres sitios; ahora está en `layout/useTheme.ts`, que usan DashboardLayout, Sidebar y ProfileMenu.
- i18n: el diccionario no cambia con el refactor. Los namespaces se llaman por área (`sidebar`, `eventBody`, `boardDay`...), no por archivo, así que partir un componente no toca los JSON. Namespaces actuales (14): common, login, availability, billing, sidebar, navbar, mobileMenu, profileMenu, calendarHeader, boardWeek, eventBody, boardMonth, boardDay, support. Al añadir uno: JSON en es/en/nl, import en `i18n/index.ts` (+ `ns`) y tipo en `i18n/i18n.d.ts`.
- **Los nombres de las piezas de los archivos que dividí salen de los componentes reales de cada archivo.** En los archivos grandes cuyo cuerpo principal no leí entero (`AdminBilling`, `GuideBilling`, `AddTourManualModal`, `MonthSheet`) los nombres internos son una propuesta: ajústalos al ver el código. (`EventBody`, `GuideDetailView` y `GuidesView` ya se leyeron enteros.)

## Archivos nuevos sin equivalente exacto

Salen de partir los archivos grandes: `features/auth/index.ts`, `shared/ui/Avatar.tsx`, `shared/ui/GuideAvatar.tsx`, `shared/ui/Card.tsx`, `shared/ui/ModalShell.tsx`, `shared/ui/ConfirmModal.tsx`, `shared/ui/ComboBox.tsx`, `shared/ui/ActionToast.tsx`, `shared/ui/WhatsAppIcon.tsx`, `shared/ui/WalkieTalkieIcon.tsx`, `shared/hooks/useIsMobile.ts`, `shared/utils/phone.ts`, `shared/utils/text.ts`, `shared/index.ts`, `features/calendars/index.ts`, `features/calendars/types.ts`, `features/calendars/events/types.ts`, `features/calendars/services/tourPhoto.adapter.ts`, `features/calendars/services/quickCreate.adapter.ts`, `features/calendars/services/boardOrder.adapter.ts`, `features/billing/index.ts`, `features/billing/services/voucher.adapter.ts`, `features/billing/services/adminVoucher.adapter.ts`, `features/billing/voucher/admin/*` (ver tabla), `features/billing/voucher/{types,constants,voucherFile}.ts`, `features/billing/voucher/{useVoucherForm,useVoucherModal}.ts`, `features/billing/voucher/{Campo,VoucherComboBox,AddToTourView}.tsx`, `features/billing/utils.ts`, `features/billing/hooks/useBillingGuides.ts`, `features/billing/hooks/useBillingExtraForm.ts`, `features/billing/components/BillingMaintenance.tsx`, `features/billing/admin/{types,helpers}.ts`, `features/billing/guide/{types,overrides}.ts`, `features/billing/guide/{GuideBillingRows,GuideBillingFilters}.tsx`, `features/guides/index.ts`, `features/directory/index.ts`, `features/metrics/index.ts`, `features/availability/index.ts`, `features/notifications/index.ts`, `features/support/index.ts`, `layout/Assistants.tsx`, `layout/useTheme.ts`, `features/calendars/board/month-sheet/{types,helpers}.ts`, `features/calendars/board/month-sheet/{Dash,ColumnsMenu,MonthSheetRow}.tsx`, `features/calendars/board/month-sheet/{useMonthRows,useRowSelection,useSheetFeedback,useSheetEditing,useHorizontalScrollbar}.ts`, `features/calendars/board/month-sheet/useSheetActions.tsx`. `features/calendars/add-tour/helpers.ts`, `features/calendars/add-tour/pdf/{types,helpers}.ts`, `features/calendars/add-tour/pdf/usePdfImport.ts`, `features/calendars/add-tour/pdf/{FileStep,PreviewPanel,ResultView}.tsx`, `features/calendars/add-tour/upload-document/{types,helpers}.ts`, `features/calendars/add-tour/upload-document/useDocumentImport.ts`, `features/calendars/add-tour/upload-document/{PreviewPanel,NewLeadersPanel,ResultView}.tsx`, `features/calendars/services/{pdfTours,documentTours}.{adapter,types}.ts`. Tanda 7: `features/calendars/add-tour/manual/{PartyFields,ServiceFields,PaxField,ScheduleFields,LeaderFields,PlaceFields,BruselasFields}.tsx`, `features/calendars/add-tour/manual/{useTourLists,useTourOptions,saveTour,relations,types,constants,helpers}.ts`, `features/calendars/services/quickCreate.types.ts`.

Tanda 9: `features/calendars/services/{eventBody,guideInvite,tourBriefings}.adapter.ts`; `features/calendars/events/event-body/{types,constants,helpers,guideOptions}.ts`, `renderNotesText.tsx`, `GuideSlotEmpty.tsx`, `TourInfoSection.tsx`, `GuidesSection.tsx`, `LeaderRow.tsx` y los hooks `{useReferenceData,useGuideAvailability,useTourFiles,useInviteSent,useCurrentGuideId,useBriefingFiles}.ts`.

Tanda 10: `features/guides/{types.ts,index.ts}`, `features/guides/services/{guides,guideDetail}.adapter.ts`; `features/guides/list/{guideOrder,useGuidesData,useGuideReorder,useMyGuideId}.ts`, `list/GuidesToolbar.tsx`; `features/guides/detail/{types,helpers}.ts`, `detail/{DetailHeader,ProfileCard,ProfileFields,GuideNotesBoxes,AvailabilityHeader,MonthCalendar,DayCell,MonthNotesSection,NoteBubble}.tsx` y los hooks `{useGuideProfile,useProfileEditor,useMonthNavigation,useGuideMonthAvailability,useGuideMonthTours,useGuideNotes,useGuideMonthStats,useLongPress,useNoteBubble}.ts`.

## consultor

Origen: `layout/Navigation/Consultor.tsx` (3074 líneas) + `Support/Services/Assistant.adapter.ts` (156). Todo Supabase sale de los componentes y vive en los dos adapters.

| Archivo nuevo (`src-01/features/consultor/`) | Qué tiene |
| --- | --- |
| `index.tsx` | `Consultor` (espera al perfil y monta el widget; quién lo ve lo decide `layout/Assistants`) |
| `ConsultorWidget.tsx` | botón flotante + panel (cabecera, mensajes, chips, input) |
| `types.ts` _(nuevo)_ | `Message`, `Agenda`, `GuideInfo`, `AssignProposal`, `BillingRequest`, `LookupRequest`, `GeminiTurn`… |
| `constants.ts` | límites, `SLOTS`, etiquetas, meses/días, sugerencias rápidas |
| `dates.ts` _(nuevo)_ | `toISODate`, `shortDate`, `weekInfo`, `monthsBetween`, `getCalendarDays`… |
| `agenda.ts` _(nuevo)_ | reglas de agenda: quién está en un tour, quién está libre (`guideStateFor`…) |
| `billingData.ts` _(nuevo)_ | tarifas y facturación con caché corta, `summarizeBilling`, `billingRange` |
| `context.ts` _(nuevo)_ | `loadContext`: el JSON que Mila "sabe" + la agenda |
| `lookups.ts` _(nuevo)_ | consultas `<lookup>` (facturación y radios) |
| `parseReply.ts` _(nuevo)_ | etiquetas de la respuesta → tarjetas |
| `prompts.ts` | `buildSystemPrompt`, `LOOKUP_RESULTS_INTRO` |
| `history.ts` | `fromStored`, `toPayload`, `buildModelHistory` |
| `greeting.ts`, `formatMessage.tsx` | saludo; negrita y teléfonos con WhatsApp |
| `providerColor.ts` _(nuevo, provisional)_ | copia de la paleta de proveedores (ver pendientes) |
| `hooks/useConsultorContext.ts` | carga/recarga del contexto |
| `hooks/useConsultorChat.ts` | mensajes, historial guardado, envío y segunda vuelta de `<lookup>` |
| `hooks/useVoiceInput.ts`, `hooks/useTouchDrag.ts` _(nuevos)_ | dictado por voz; arrastre del botón en táctil |
| `services/consultor.adapter.ts` | disponibilidad, guías, radios, datos para editar tour, llamada a Gemini |
| `services/assistant.adapter.ts` | **movido desde `support/services/`**: historial de conversaciones y contexto extra |
| `components/` | `TourCard`, `TourEditForm`, `DetailRow`, `GuideCard`, `MiniCalendar`, `AssignCard`, `BillingCard`, `MiniKpi`, `MessageBubble` _(nuevo)_, `HistoryPanel` _(nuevo)_ |

## shared/domain/tours (antes Calendars/Services/Supabase.adapter)

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Calendars/CreateEventModal.tsx` | 462 | **ELIMINAR al final (el tipo CalendarEvent ya está en shared/domain/tours/types.ts)** |
| `Calendars/ProviderColors.ts` | 197 | `src-01/shared/domain/tours/providerColors.ts` |
| `Calendars/Services/Supabase.adapter.ts` | 1461 | dividir en: `src-01/shared/domain/tours/{types,period,tourMapper,tours.adapter,duplicateTour,assignments.adapter,assignableGuides.adapter,radios.adapter,guideComments.adapter,index}.ts` |
| `Calendars/TourStatusBadge.tsx` | 76 | `src-01/shared/domain/tours/TourStatusBadge.tsx` |

## shared/domain/billing y availability

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Availability/Availability.utils.ts` | 38 | **hecho** → `src-01/shared/utils/date.ts` (todo era fecha pura; no hay `availability.utils.ts`) |
| `Availability/Services/Availability.adapter.ts` | 244 | **hecho** → `src-01/shared/domain/availability/{types,availability.adapter,index}.ts` (sin cast: `guide_day_notes` ya está en los tipos) |
| `Billing/BillingRules.ts` | 928 | dividir en: `src-01/shared/domain/billing/{types,constants,rates,cities,invoicing,hours,finance,monthBilling,index}.ts` |
| `Billing/Services/Billing.adapter.ts` | 363 | `src-01/shared/domain/billing/billing.adapter.ts` |
| `Billing/Services/BillingRates.adapter.ts` | 45 | `src-01/shared/domain/billing/billingRates.adapter.ts` |

## Raíz, lib, types, i18n

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `App.tsx` | 25 | dividir en: `src-01/app/App.tsx` y `src-01/app/providers.tsx` |
| `cally-types.d.ts` | 11 | **eliminar**: ningún archivo usa `<calendar-date>` ni `<calendar-month>` |
| `i18n/LanguageSwitcher.tsx` | 47 | `src-01/shared/ui/LanguageSwitcher.tsx` (su import pasa a `../../i18n`) |
| `i18n/i18n.d.ts` | 28 | `src-01/i18n/i18n.d.ts` |
| `i18n/index.ts` | 156 | `src-01/i18n/index.ts` |
| `index.css` | 57 | `src-01/index.css` |
| `lib/supabaseClient.ts` | 9 | `src-01/lib/supabaseClient.ts` |
| `main.tsx` | 21 | `src-01/main.tsx` |
| `types/database.types.ts` | 4301 | `src-01/types/database.types.ts` |

## layout

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `layout/DashboardLayout.tsx` | 133 | dividir en: `src-01/layout/DashboardLayout.tsx`, `layout/types.ts`, `layout/Assistants.tsx` (regla Consultor / GuideHelp), `layout/useTheme.ts` (tema, compartido con Sidebar y ProfileMenu) |
| `layout/Navigation/MobileMenu.tsx` | 140 | `src-01/layout/MobileMenu.tsx` |
| `layout/Navigation/Navbar.tsx` | 51 | `src-01/layout/Navbar.tsx` |
| `layout/Navigation/ProfilMenu.tsx` | 569 | `src-01/layout/ProfileMenu.tsx` |
| `layout/Navigation/Sidebar.tsx` | 342 | `src-01/layout/Sidebar.tsx` |

## auth (antes login)

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `login/AuthContext.tsx` | 264 | `src-01/features/auth/AuthContext.tsx` |
| `login/CookiesPolicy.tsx` | 283 | `src-01/features/auth/legal/CookiesPolicy.tsx` |
| `login/LoginPage.tsx` | 1416 | dividir en: `src-01/features/auth/login/{index.tsx,IconInput,ModalHeading,ErrorBox,SupportModal,ForgotPasswordModal,ResetPasswordModal}.tsx` |
| `login/PrivacyPolicy.tsx` | 287 | `src-01/features/auth/legal/PrivacyPolicy.tsx` |
| `login/ProtectedRoute.tsx` | 25 | `src-01/features/auth/ProtectedRoute.tsx` |
| `login/TermOfService.tsx` | 242 | `src-01/features/auth/legal/TermsOfService.tsx` |

## calendars

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Calendars/AddTourManualModal.tsx` | 1594 | **hecho**, dividir en: `src-01/features/calendars/add-tour/manual/index.tsx` (solo compone); `.../SearchField.tsx`, `TourFormFields.tsx`, `useAddTourForm.ts`; `.../PartyFields.tsx`, `ServiceFields.tsx`, `PaxField.tsx`, `ScheduleFields.tsx`, `LeaderFields.tsx`, `PlaceFields.tsx`, `BruselasFields.tsx` _(nuevos)_; `.../useTourLists.ts`, `useTourOptions.ts`, `saveTour.ts`, `relations.ts`, `types.ts`, `constants.ts`, `helpers.ts` _(nuevos)_; `src-01/features/calendars/services/quickCreate.{adapter,types}.ts` |
| `Calendars/AddTourMenu.tsx` | 337 | **hecho** → `src-01/features/calendars/add-tour/AddTourMenu.tsx` |
| `Calendars/AddTourPdfModal.tsx` | 1448 | **hecho**, dividir en: `src-01/features/calendars/add-tour/pdf/index.tsx` (255 líneas, solo compone); `.../SettingsCard.tsx`, `DayRow.tsx`, `RejectedItem.tsx`, `EditDayModal.tsx`, `constants.ts`; `.../usePdfImport.ts` _(nuevo: estado y acciones)_, `types.ts` _(nuevo)_, `helpers.ts` _(nuevo)_; `.../FileStep.tsx`, `PreviewPanel.tsx`, `ResultView.tsx` _(nuevos: un paso cada uno)_; `src-01/features/calendars/services/pdfTours.{adapter,types}.ts` _(nuevos: la llamada a la edge `import-tour-pdf`)_ |
| `Calendars/AddTourPhotoModal.tsx` | 1041 | **hecho**, dividir en: `src-01/features/calendars/add-tour/photo/{index.tsx,PhotoRow,RejectedRow,EditPhotoModal}.tsx` |
| `Calendars/AddTourWhatsappModal.tsx` | 1053 | **hecho**, dividir en: `src-01/features/calendars/add-tour/whatsapp/{index.tsx,PreviewRow,SummaryChips,EditTourModal}.tsx` |
| `Calendars/BoardDay.tsx` | 759 | **hecho**, dividir en: `src-01/features/calendars/board/day/index.tsx` (202 líneas); `EventCard.tsx` (226); `PeriodHeader.tsx`; `RejectModal.tsx`; `AssignmentDot.tsx`; `constants.ts`; `{types,helpers}.ts` _(nuevos)_; `{GuideBubble,ActionToast}.tsx` _(nuevos, locales)_ |
| `Calendars/BoardMonth.tsx` | 190 | **hecho** → `src-01/features/calendars/board/BoardMonth.tsx` (182 líneas; solo cambian imports) |
| `Calendars/BoardWeek.tsx` | 399 | **hecho** → `src-01/features/calendars/board/BoardWeek.tsx` (385 líneas, un solo archivo; `fetchIsAdmin` → `useAuth().isAdmin`) |
| `Calendars/CalendarHeader.tsx` | 298 | **hecho** → `src-01/features/calendars/board/CalendarHeader.tsx` (298 líneas; solo cambian imports) |
| `Calendars/CalendarView.tsx` | 388 | **hecho**, dividir en: `src-01/features/calendars/board/CalendarView.tsx` (253 líneas); `calendarDates.ts` _(nuevo: `shiftDate`, `shiftMonth`, `formatHeaderLabel`)_; `useCalendarFilters.ts` _(nuevo)_; `useOpenTourFromIntent.ts` _(nuevo: llegada desde una notificación)_ |
| `Calendars/Collapsiblesection.tsx` | 41 | `src-01/shared/ui/CollapsibleSection.tsx` |
| `Calendars/Events/AddReservationModal.tsx` | 247 | **NO MIGRAR: nadie lo importa. Confirma con `npx knip` y bórralo** |
| `Calendars/Events/AttachmentRequirements.ts` | 72 | **hecho** → `src-01/features/calendars/services/attachmentRequirements.adapter.ts` + `hooks/useAttachmentRequirements.ts` |
| `Calendars/Events/EventBody.tsx` | 2865 | **hecho (tanda 9)**, dividir en `src-01/features/calendars/events/event-body/`: `index.tsx` (211 líneas, solo compone); `TourInfoSection.tsx` (columna izquierda), `GuidesSection.tsx` (columna derecha); `LeaderRow`, `InfoRow`, `AreaField`, `NotesRow`, `NotesModal`, `RadiosRow`, `RadioGuidePicker`, `BriefingRow`, `GuideSlotRow`, `GuideSlotEmpty` _(nuevo)_, `StatusBadge`, `PhotoGrid`, `PhotoReview`, `TourCommentsBlock` (.tsx); `renderNotesText.tsx` _(nuevo)_; `types.ts`, `constants.ts`, `helpers.ts`, `guideOptions.ts` _(nuevos)_; hooks _(nuevos)_: `useReferenceData`, `useGuideAvailability`, `useTourFiles`, `useInviteSent`, `useCurrentGuideId`, `useBriefingFiles`. Servicios nuevos en `features/calendars/services/`: `eventBody.adapter.ts`, `guideInvite.adapter.ts`, `tourBriefings.adapter.ts` |
| `Calendars/Events/EventHeader.tsx` | 166 | **hecho** → `src-01/features/calendars/events/EventHeader.tsx` |
| `Calendars/Events/EventPage.tsx` | 633 | **hecho**, dividir en: `src-01/features/calendars/events/EventPage.tsx`; `.../useTourForm.ts`, `constants.ts`; `.../useTourStatus.ts`, `EventBanner.tsx`, `ConfirmDialogs.tsx`, `types.ts` _(nuevos)_; `src-01/shared/hooks/useIsMobile.ts` _(sale de aquí)_ |
| `Calendars/Events/GuideBillingPanel.tsx` | 414 | **hecho**, dividir en: `src-01/features/calendars/events/GuideBillingPanel.tsx`; `.../useTourBillingPreview.ts`, `GuideBillingDetails.tsx`, `guideBillingFormat.ts` _(nuevos)_ |
| `Calendars/Events/GuideComboBox.tsx` | 165 | **NO MIGRAR: nadie lo importa. Confirma con `npx knip` y bórralo** |
| `Calendars/Events/GuidePickerModal.tsx` | 410 | **hecho**, dividir en: `src-01/features/calendars/events/GuidePickerModal.tsx`; `.../useGuideFilters.ts`, `GuideOption.tsx`, `FilterChips.tsx`, `guidePicker.ts` _(nuevos)_ |
| `Calendars/Events/LanguageFlag.tsx` | 109 | `src-01/shared/ui/LanguageFlag.tsx` |
| `Calendars/Events/LanguageNames.ts` | 108 | `src-01/shared/utils/languageNames.ts` |
| `Calendars/Events/Services/TourAttachments.adapter.ts` | 283 | **hecho** → `src-01/shared/domain/tours/attachments.adapter.ts` + `attachments.types.ts` |
| `Calendars/Events/TourAttachments.tsx` | 452 | **hecho**, dividir en: `src-01/features/calendars/events/TourAttachments.tsx`; `.../PhotoRow.tsx`, `useTourAttachments.ts`, `attachmentsConfig.tsx` _(nuevos)_ |
| `Calendars/GuideAvailabilityPanel.tsx` | 438 | **hecho**, dividir en: `src-01/features/calendars/board/GuideAvailabilityPanel.tsx` (150 líneas, solo vista); `useDayGuides.ts` _(nuevo: disponibilidad del día + memos)_; `dayGuides.ts` _(nuevo: tipos, constantes y funciones puras)_ |
| `Calendars/Guidecard.tsx` | 116 | **hecho** → `src-01/features/calendars/board/GuideCard.tsx` (sin cambios; solo el nombre) |
| `Calendars/MobileHeader.tsx` | 269 | **hecho** → `src-01/features/calendars/board/MobileHeader.tsx` (261 líneas; `pad`/`getTodayStr` desde `shared/utils/date`) |
| `Calendars/MonthSheet.tsx` | 2228 | **hecho**, dividir en: `src-01/features/calendars/board/month-sheet/index.tsx` (125 líneas, solo compone); `.../MonthSheetToolbar.tsx`, `MonthSheetTable.tsx`, `MonthSheetRow.tsx` _(nuevo)_, `ColumnsMenu.tsx` _(nuevo)_; `.../columns.tsx`, `constants.ts`, `types.ts` _(nuevo)_, `helpers.ts` _(nuevo)_; `.../Pill.tsx`, `Chip.tsx`, `Dash.tsx` _(nuevo)_, `GuideValue.tsx`, `CellEditor.tsx`, `GuidePicker.tsx`, `TourList.tsx`, `EditTourModal.tsx`; `.../useMonthSheet.ts` (une las piezas), `useHiddenColumns.ts`, y _(nuevos)_ `useMonthRows.ts`, `useRowSelection.ts`, `useSheetFeedback.ts`, `useSheetActions.tsx`, `useSheetEditing.ts`, `useHorizontalScrollbar.ts`; `src-01/shared/ui/ModalShell.tsx` y `ConfirmModal.tsx` (salen de aquí) |
| `Calendars/NoGuideCorner.tsx` | 62 | **hecho** → `src-01/features/calendars/board/NoGuideCorner.tsx` (sin cambios) |
| `Calendars/Services/UseSupabaseEvents.ts` | 266 | **hecho** → `src-01/features/calendars/hooks/useSupabaseEvents.ts` |
| `Calendars/Services/Whatsapptours.adapter.ts` | 170 | **hecho** → `src-01/features/calendars/services/whatsappTours.adapter.ts` |
| `Calendars/SortableTour.tsx` | 33 | **hecho** → `src-01/features/calendars/board/SortableTour.tsx` (sin cambios) |
| `Calendars/UploadTourDocumentModal.tsx` | 1159 | **hecho**, dividir en: `src-01/features/calendars/add-tour/upload-document/index.tsx` (216 líneas, solo compone); `.../AgendaPicker.tsx`, `TourCard.tsx`, `EditRowModal.tsx`, `constants.ts`; `.../useDocumentImport.ts` _(nuevo: estado y acciones)_, `types.ts` _(nuevo)_, `helpers.ts` _(nuevo)_; `.../PreviewPanel.tsx`, `NewLeadersPanel.tsx`, `ResultView.tsx` _(nuevos)_; `src-01/features/calendars/services/documentTours.{adapter,types}.ts` _(nuevos: la llamada a la edge `import-tour-document`)_ |
| `Calendars/UseGuideAvatar.ts` | 80 | `src-01/shared/hooks/useGuideAvatars.ts` |

## billing

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Billing/AddBillingExtraModal.tsx` | 499 | **hecho**, dividir en: `src-01/features/billing/components/AddBillingExtraModal.tsx` (vista, 317 líneas); `src-01/features/billing/hooks/useBillingExtraForm.ts` _(nuevo: estado, validación y guardado)_ |
| `Billing/AdminBilling.tsx` | 1028 | **hecho**, dividir en: `src-01/features/billing/admin/{index.tsx,useAdminBilling.ts,AdminBillingSummary.tsx,AdminProviderSection.tsx,AdminBillingTable.tsx}` (`AdminProviderSection` sustituye al `AdminBillingFilters` previsto); `admin/{types,helpers}.ts` _(nuevos)_ |
| `Billing/BillingBlocks.tsx` | 164 | **hecho** (ya sin formateadores: están en `shared/utils/format`): `src-01/features/billing/components/BillingBlocks.tsx` |
| `Billing/BillingCharts.tsx` | 258 | **hecho**: `src-01/features/billing/components/BillingCharts.tsx` |
| `Billing/BillingView.tsx` | 420 | **hecho**, dividir en: `src-01/features/billing/components/BillingView.tsx`; `components/BillingMaintenance.tsx` _(nuevo)_; `hooks/useBillingGuides.ts` _(nuevo)_ |
| `Billing/ExportExcelButton.tsx` | 49 | **hecho**: `src-01/features/billing/components/ExportExcelButton.tsx` |
| `Billing/GuideBilling.tsx` | 863 | **hecho**, dividir en: `src-01/features/billing/guide/{index.tsx,useGuideBilling.ts,GuideBillingSummary.tsx,GuideBillingTable.tsx}`; `guide/{GuideBillingFilters,GuideBillingRows}.tsx` _(nuevos)_; `guide/types.ts` _(nuevo)_; `guide/overrides.ts` _(nuevo: `loadOverrides`, `saveOverrides`)_; `src-01/features/billing/utils.ts` _(nuevo: `isCollectable`, estaba duplicada en Admin y Guide)_ |
| `Billing/OperatorRateStable.tsx` | 197 | **hecho**: `src-01/features/billing/components/OperatorRateTable.tsx` |
| `Billing/Services/BillingExport.ts` | 214 | **hecho**: `src-01/features/billing/services/billingExport.ts` (su `supabase` suelto pasó a `fetchGuideName` del adapter) |
| `Billing/Services/BillingExtra.adapter.ts` | 403 | **hecho**: `src-01/features/billing/services/billingExtra.adapter.ts` (+ `fetchGuideName`) |
| `Billing/Services/CommissionPayments.adapter.ts` | 59 | **hecho**: `src-01/features/billing/services/commissionPayments.adapter.ts` |
| `Billing/Voucher/GenerarVoucher.tsx` | 492 | **hecho**, dividir en: `src-01/features/billing/voucher/GenerarVoucher.tsx` (vista, 217 líneas); `useVoucherForm.ts`, `Campo.tsx`, `VoucherComboBox.tsx` _(nuevos)_ |
| `Billing/Voucher/GenerarVoucherAdmin.tsx` | 1305 | **hecho**, dividir en: `src-01/features/billing/voucher/admin/index.tsx` (155 líneas); `useVoucherAdmin.ts`; `useExpSelector.ts` _(nuevo)_; `ExpSection.tsx`, `CompanySection.tsx`, `ItemsSection.tsx`, `GuidesSection.tsx`, `IssuerSection.tsx`, `ResultPanel.tsx` _(nuevos)_; `AdminHistory.tsx`; `Seccion.tsx`, `Campo.tsx`; `types.ts`, `constants.ts`, `helpers.ts` _(nuevos)_; `src-01/features/billing/services/adminVoucher.adapter.ts` _(nuevo)_ |
| `Billing/Voucher/VoucherHistory.tsx` | 200 | **hecho**: `src-01/features/billing/voucher/VoucherHistory.tsx` (su `supabase` y `fetch` pasan a `services/voucher.adapter.ts`) |
| `Billing/Voucher/VoucherModal.tsx` | 345 | **hecho**, dividir en: `src-01/features/billing/voucher/VoucherModal.tsx`; `useVoucherModal.ts`, `AddToTourView.tsx`, `voucherFile.ts` _(nuevos)_ |

## guides

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `guides/Draggablesuide.tsx` | 63 | `src-01/features/guides/list/DraggableGuide.tsx` **hecho** |
| `guides/GuideButton.tsx` | 141 | `src-01/features/guides/list/GuideButton.tsx` **hecho** |
| `guides/GuideDetailView.tsx` | 2601 | **hecho (tanda 10)**, dividir en `src-01/features/guides/detail/`: `index.tsx` (275 líneas, solo compone); `constants.ts` (meses, días, degradado, mapa de banderas); `calendar.utils.ts`, `helpers.ts`, `types.ts` _(nuevos)_; `DayEventsModal.tsx`, `NoteDayPickerModal.tsx`, `RoleSwitch.tsx`, `OrangeBox.tsx`, `RadioControl.tsx`, `AvatarWithBadges.tsx`, `InfoLine.tsx`, `LanguageChip.tsx`, `TourEventView.tsx`; nuevos: `DetailHeader`, `ProfileCard`, `ProfileFields`, `GuideNotesBoxes`, `AvailabilityHeader`, `MonthCalendar`, `DayCell`, `MonthNotesSection`, `NoteBubble` (.tsx); hooks nuevos: `useGuideProfile`, `useProfileEditor`, `useMonthNavigation`, `useGuideMonthAvailability`, `useGuideMonthTours`, `useGuideNotes`, `useGuideMonthStats`, `useLongPress`, `useNoteBubble`. `WalkieTalkieIcon`, `WhatsAppIcon` y `useIsMobile` salen a `shared`; `Avatar` y `Card` se importan de `shared/ui` |
| `guides/GuideDragHandle.ts` | 33 | `src-01/features/guides/list/GuideDragHandle.ts` **hecho** |
| `guides/GuideTierColumn.tsx` | 126 | `src-01/features/guides/list/GuideTierColumn.tsx` **hecho** |
| `guides/GuideTiers.tsx` | 122 | `src-01/features/guides/list/GuideTiers.tsx` **hecho** |
| `guides/GuideTourCard.tsx` | 243 | `src-01/features/guides/list/GuideTourCard.tsx` **hecho** |
| `guides/GuidesView.tsx` | 836 | **hecho (tanda 10)**, dividir en: `src-01/features/guides/list/GuidesView.tsx` (209 líneas); `useGuidesData.ts`, `GuidesToolbar.tsx`; nuevos: `useGuideReorder.ts` (arrastre y guardado del orden), `useMyGuideId.ts` (guía: su propio registro), `guideOrder.ts` (agrupar, filtrar y mover: funciones puras). Servicios nuevos: `src-01/features/guides/services/{guides,guideDetail}.adapter.ts`; `src-01/features/guides/types.ts` (`Guide`, `GuidePatch`, `ProfileRole`) e `index.ts` |
| `guides/ProviderColor.ts` | 35 | `src-01/shared/domain/tours/providerColors.ts`; **hecho: FUSIONADO con Calendars/ProviderColors.ts** |

## directory (hecho, tanda 13)

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Directory/DirectoryAddForm.tsx` | 166 | `src-01/features/directory/DirectoryAddForm.tsx` **hecho** |
| `Directory/DirectoryAttachmentRules.tsx` | 345 | `src-01/features/directory/DirectoryAttachmentRules.tsx` **hecho** |
| `Directory/DirectoryList.tsx` | 467 | `src-01/features/directory/DirectoryList.tsx` **hecho** |
| `Directory/DirectoryMergeModal.tsx` | 126 | `src-01/features/directory/DirectoryMergeModal.tsx` **hecho** |
| `Directory/DirectoryOperator.tsx` | 27 | `src-01/features/directory/DirectoryOperator.tsx` **hecho** |
| `Directory/DirectoryProvider.tsx` | 233 | `src-01/features/directory/DirectoryProvider.tsx` **hecho** |
| `Directory/DirectoryRates.tsx` | 848 | `src-01/features/directory/rates/{index.tsx,CobroToggle.tsx,ProductCell.tsx,MoneyInput.tsx,constants.ts,rateRow.ts,useOperatorRates.ts}` **hecho** |
| `Directory/DirectoryTourleader.tsx` | 30 | `src-01/features/directory/DirectoryTourleader.tsx` **hecho** |
| `Directory/DirectoryUtils.ts` | 116 | `src-01/features/directory/directoryUtils.ts` **hecho** |
| `Directory/DirectoryView.tsx` | 183 | `src-01/features/directory/DirectoryView.tsx` **hecho** |
| `Directory/ProviderEditModal.tsx` | 568 | `src-01/features/directory/provider-edit/{index.tsx,colorTarget.ts,Segmented.tsx,SampleCard.tsx,SwatchGrid.tsx}` **hecho** (partido: superaba las 500 líneas) |
| `Directory/Services/Directory.adapter.ts` | 336 | `src-01/features/directory/services/{directory.adapter.ts,directory.types.ts,directory.parsers.ts}` **hecho** |
| _(nuevo)_ | | `src-01/features/directory/index.ts` (exporta `DirectoryView`) |

## metrics

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Metrics/AdminOverview .tsx` | 192 | `src-01/features/metrics/AdminOverview.tsx` |
| `Metrics/GuideOverview.tsx` | 191 | `src-01/features/metrics/GuideOverview.tsx` |
| `Metrics/MetricsBlocks.tsx` | 908 | dividir en: `src-01/features/metrics/components/{AnimatedNumber,KPICard,CountList,GuideRankList,MonthlyChart,LoadingBlock,ErrorBlock}.tsx` y `src-01/features/metrics/hooks/{useCountUp,useGrow,useAsyncData}.ts`. **`Avatar` y `Card` (que `GuideDetailView` importaba de aquí) van a `shared/ui/{Avatar,Card}.tsx`** |
| `Metrics/MetricsView.tsx` | 132 | `src-01/features/metrics/MetricsView.tsx` |
| `Metrics/Services/Metrics.adapter.ts` | 455 | `src-01/features/metrics/services/metrics.adapter.ts` (`fetchGuideMonthStats` y `GuideMonthStats` los usa `guides`: exportarlos en el `index.ts` de metrics) |

## availability

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Availability/GuideAvailabilityBase.tsx` | 458 | **hecho** → `features/availability/{GuideAvailabilityBase,AvailabilityHeader,AvailabilityCalendar,AvailabilityDayCell,AvailabilityNotesAside}.tsx` + `useGuideAvailability.ts`, `useMonthNav.ts`, `types.ts`, `index.ts` |
| `Availability/AvailabilityPickerModal.tsx` | 398 | **hecho** → `features/availability/picker/{AvailabilityPickerModal,PickerCalendarGrid,ShiftSelector}.tsx` + `useAvailabilityPicker.ts` |
| `Availability/DayNoteModal.tsx` | 133 | **hecho** → `features/availability/picker/DayNoteModal.tsx` |

Notas: `PickerMode` pasa a `features/availability/types.ts`. Se quitó el import sin usar de `LanguageSwitcher`. `cally.d.ts`: ningún archivo de disponibilidad usa elementos cally, no se añade nada. **`AvailabilityPickerModal` y `DayNoteModal` los usa `guides/detail`: exportarlos en `features/availability/index.ts`.**

## notifications

| Archivo actual | Líneas | Nuevo destino |
| --- | ---: | --- |
| `Notifications/NavegationIntent.tsx` | 71 | `src-01/features/notifications/NavigationIntent.tsx` |
| `Notifications/NotificationBell.tsx` | 108 | `src-01/features/notifications/NotificationBell.tsx` |
| `Notifications/NotificationContent.tsx` | 248 | `src-01/features/notifications/NotificationContent.tsx` |
| `Notifications/NotificationItem.tsx` | 78 | `src-01/features/notifications/NotificationItem.tsx` |
| `Notifications/NotificationList.tsx` | 121 | `src-01/features/notifications/NotificationList.tsx` |
| `Notifications/NotificationView.tsx` | 25 | `src-01/features/notifications/NotificationView.tsx` (**candidato a borrar**, ver tabla al inicio) |
| `Notifications/NotificationsMobile.tsx` | 87 | `src-01/features/notifications/NotificationsMobile.tsx` (**candidato a borrar**, ver tabla al inicio) |
| `Notifications/Services/Notifications.adapter.ts` | 116 | `src-01/features/notifications/services/notifications.adapter.ts` |
| `Notifications/UseNotifications.tsx` | 193 | `src-01/features/notifications/useNotifications.tsx` |

## support

Origen: `Support/` (6 archivos). `Assistant.adapter.ts` pasó a `consultor` (es de Mila, no de soporte). Los tipos que antes eran `db as any` ya usan `supabase` tipado (las tablas están en `database.types.ts`).

| Archivo nuevo (`src-01/features/support/`) | Qué tiene |
| --- | --- |
| `index.ts` | `AdminTickets`, `GuideHelpWidget`, `useOpenTicketsCount` |
| `AdminTickets.tsx` | lista de tickets de coordinación (filtros, KPIs) |
| `TicketDetail.tsx` _(nuevo)_ | detalle: estado, prioridad, respuesta, fotos |
| `useOpenTicketsCount.ts` _(nuevo)_ | antes dentro de `AdminTickets`; la insignia del Sidebar |
| `ticketStyles.ts`, `formatDate.ts` _(nuevos)_ | colores de estado; fechas según `i18n.language` |
| `services/support.adapter.ts` | tickets, fotos, agente `guide-assistant`. Sin textos de pantalla: los errores son `SupportError` con código |
| `help/GuideHelpWidget.tsx` | botón flotante + panel (inicio, enviado) |
| `help/HelpChat.tsx`, `help/useHelpChat.ts` _(nuevos)_ | chat con Nora y su estado |
| `help/TicketForm.tsx`, `help/MyTickets.tsx` | formulario de ticket; "Mis tickets" |
| `help/SupportIcon.tsx`, `help/useDraggableFab.ts`, `help/constants.ts` | icono; botón arrastrable; nombre del agente y chips |

i18n: namespace `support` (`es/en/nl/support.json`, 96 claves iguales en los tres), registrado en `i18n/index.ts` y `i18n.d.ts`.

## API pública que espera el layout (`index.ts` de cada sección)

| Sección | Exporta |
| --- | --- |
| `auth` | `AuthProvider`, `useAuth`, `ProtectedRoute`, `PrivacyPolicy`, `CookiesPolicy`, `TermsOfService` (hecho) |
| `calendars` | `CalendarView`. **Además, `guides/detail` necesita `EventPage` y `useSupabaseEvents`** |
| `metrics` | `MetricsView`. **Además, `guides/detail` necesita `fetchGuideMonthStats` y el tipo `GuideMonthStats`** |
| `availability` | `GuideAvailabilityBase`. **Además, `guides/detail` necesita `AvailabilityPickerModal` y `DayNoteModal`** |
| `guides` | `GuidesView` (hecho, `index.ts` creado en la tanda 10) |
| `billing` | `BillingView`, `Voucher` (de `GenerarVoucher`), `VoucherAdmin` (`voucher/admin`) (hecho) |
| `directory` | `DirectoryView` |
| `support` | `AdminTickets`, `GuideHelpWidget`, `useOpenTicketsCount` (hecho) |
| `consultor` | `Consultor` (hecho) |
| `notifications` | `NavigationIntentProvider`, `useNavigationIntent`, `type NavTarget`, `NotificationsProvider`, `NotificationBell` (hecho; `useNotifications`, `NotificationsMobile` y `NotificationView` no se exportan porque nadie fuera los usa) |

## Pendiente para cuando lleguemos a cada sección

- **notifications:** sin dependencia del layout: `NavigationIntent` ya define su propio `IntentView` (`calendario` | `guias`), subconjunto de `ActiveView`. `NotificationsMobile` y `NotificationView` son candidatos a borrar (ver tabla "Candidatos a borrar" al inicio). Textos en español fijos (incluido el `es` de `fmtDate`/`timeAgo`) pendientes de i18n con un namespace `notifications`. `useIsDesktop` de `NotificationBell` es local: al llenar `shared/hooks/useIsMobile.ts`, comprobar si el breakpoint (1024) coincide y reutilizarlo.
- **layout/ProfileMenu:** llama a `supabase` directo (storage, `profiles`, `auth.updateUser`). Al partirlo, esas llamadas van a un `profile.adapter.ts` (regla 6). Quitar también el componente `MenuContent` definido dentro del render.
- **layout/Sidebar:** "Suppliers" y "tourmanager-IA" son texto fijo a propósito (no se traducen). La versión `v2.0.0` se profesionalizará con control de versiones; esta refactorización ya justifica subir de versión.
- **auth:** `SUPPORT_EMAIL` tiene el Gmail personal en el código público (sustituir por el identificador de FormSubmit) y el "Cargando..." de `ProtectedRoute` no pasa por i18n.
- **i18n:** al terminar, comprobar que es/en/nl tienen las mismas claves en los 14 namespaces (si falta una, i18next cae a español sin avisar).

## Contrato que `support`, `consultor`, `events` y `guides` esperan de `shared/` (a verificar al llenarlo)

Estos imports apuntan a archivos aún vacíos o por confirmar. Los nombres son los del código original; si al migrar `shared/` alguno cambia, se ajusta en un solo sitio.

| Import | Nombres que se usan |
| --- | --- |
| `shared/domain/tours` (index) | `fetchTours`, `adminConfirmAssignment`, `assignGuideToTour`, `isTourWithoutGuide`, `TourStatusBadge`, tipos `CalendarEvent`, `GuideSlot` |
| `shared/domain/availability` (index) | `fetchAvailabilityForRange`, `fetchNotesForRange`, `saveDayNotes`, tipos `GuideAvailability`, `AvailabilityStatus` |
| `shared/domain/billing` (index, **hecho**) | `buildMonthBilling`, `setOperatorRates`, `fetchMonthTours`, `fetchRateEntries`, tipos `BillingTour`, `MonthBilling` |
| `shared/utils/format` **(hecho)** | `formatEuro`, `formatEuroOrDash`, `formatMonth`, `generateMonths`, `formatEntryDate`: salen de `Billing/BillingBlocks.tsx`. Las vistas de `billing` deben importarlos de aquí, ya no de `BillingBlocks` |
| `shared/utils/date` (**hecho**) | `pad`, `getTodayStr` (los usan `guides/detail` y `calendars`) |
| `shared/utils/phone` | `normalizeWhatsAppPhone(phone)` (solo dígitos) |
| `shared/ui/WhatsAppIcon` | export por defecto, prop `size` (entregado en la tanda 9; `guides/detail` lo usa con `size={16}`) |
| `shared/ui/WalkieTalkieIcon` | export por defecto, prop `size` (entregado en la tanda 9) |
| `shared/ui/Avatar`, `shared/ui/Card` | **export por defecto** (así los importa `guides/detail`): `Avatar` con `profile={{ name, photoUrl }}` y `size`; `Card` con `className`. Salen de `Metrics/MetricsBlocks.tsx`. Si los exportas con nombre, cambia un import en `AvatarWithBadges.tsx` y otro en `ProfileCard.tsx` |
| `shared/hooks/useIsMobile` | export por defecto (hecho en la tanda 8) |
| `assets/lenguage-logos/spainFlag.png` | lo usa `TourCard` de consultor |

## Pendiente de `support` y `consultor`

- **consultor, i18n:** Mila habla solo en español (prompt, dictado `es-ES` y textos de las tarjetas). Se deja fijo, como `notifications`. Si algún día se traduce, namespace `consultor`.
- **consultor, `providerColor.ts`:** copia de la paleta de `BoardDay`/`BoardWeek`. Al migrar `shared/domain/tours/providerColors.ts`, usar esa y borrar el archivo.
- **consultor, `dates.ts`:** comprobar contra `shared/utils/date.ts` qué helpers (`toISODate`, `pad`) ya existen allí.
- **consultor, `any` de `CalendarEvent.meta`:** resuelto (ver "Tipado de `meta`"): `agenda.ts`, `context.ts`, `TourCard.tsx` y `AssignCard.tsx` ya no llevan `eslint-disable` ni `any`.
- **consultor, textos del adapter:** `consultor.adapter.ts` y `lookups.ts` lanzan mensajes en español que Mila ve; coherente con lo anterior.
- **support, agente `guide-assistant`:** no recibe el idioma de la guía. Si la guía escribe en neerlandés la IA suele contestar en el mismo idioma, pero conviene pasarle `i18n.language` en la edge function.
- **Cambios de BD que no he podido probar:** quitar `db as any` hace que `support.adapter.ts` y `assistant.adapter.ts` se comprueben contra `database.types.ts`; hay que pasar `tsc` en el proyecto real.

## Notas de `shared/domain/billing` (hecho)

- Los tipos de los datos de los adapters (`BillingTour`, `RateOverride`, `GuideBillingSetting`, `BillingViewer`...) viven ahora en `types.ts` junto a los de las reglas, para que reglas y adapters no se importen entre sí. Todo se importa desde el `index`.
- Archivos nuevos respecto a lo planificado: ninguno. Funciones que cambian de sitio: `slotKeyOf` → `monthBilling.ts`; `normalize` → `cities.ts`; `rateToOverride` → `finance.ts`; `getOperatorRates` → `rates.ts`. Todas siguen exportadas por el `index`.
- Único cambio de lógica interna: la regla "¿se factura?" (columna Facturar → tipo/ciudad → visita → notas → efectivo) estaba escrita dos veces (`findRate` y `wantsInvoiceFor`); ahora es `resolveWantsInvoice` en `invoicing.ts`. Mismo resultado.
- `billing.adapter.ts` y `billingRates.adapter.ts` ya no usan el cast `db as any`/`rpc` sin tipar: `tour_guide_billing`, `operator_rates` y `admin_set_guide_billing` están en `database.types.ts`. Las columnas de la RPC son opcionales en los tipos, así que se envía `undefined` donde antes iba `null`. **Comprobar con `tsc` real** (y que el guardado de alcance/tarifa manual sigue funcionando).
- Comprobado: el módulo nuevo da exactamente los mismos importes que `BillingRules.ts` original con 5 conjuntos de 300 tours sintéticos (alcances, tarifas manuales, back-ups, elección manual de franja).
- Textos de error de los adapters en español fijo (`Error obteniendo tours...`): pasarlos por i18n cuando se haga la vista de billing.

## Notas de `features/billing` (todo menos voucher: hecho)

- **Comprobado:** TypeScript sin nombres sin definir ni imports sin usar, y formato prettier. **No** se comparó el render con el original: hacer `tsc` en el proyecto y probar a mano las vistas de admin y guía, el modal "Añadir cobro" y la descarga del Excel.
- **Casts de Supabase:** `billingExtra.adapter.ts` y `commissionPayments.adapter.ts` usan ya `supabase` tipado (regla 8). Solo quedan dos `as unknown as` sobre el resultado de selects con joins (`RadioRow`, `MonthRadioRow`). `get_guide_month_radios` tiene que estar en tu `database.types.ts` actual; en la copia vieja que yo tengo no está.
- **`billingExport.ts`:** `BillingPeriod` ahora incluye `FULLDAY`, así que añadí `FULLDAY: 3` a `PERIOD_ORDER` (los tours de día completo salen después de NT en el Excel).
- **`services/billingExport.ts`** importa `loadOverrides` de `../guide/overrides`.
- **`components/BillingCharts.tsx`** define su propio `ChartGroup`; debe ser compatible con `ProviderGroup` (`admin/types.ts`).
- **`OperatorRateTable.tsx`:** quité `const radio = ...`, que no se usaba.
- **Textos en español fijo** (pendientes de i18n): errores de los adapters, `alert(...)` de `ExportExcelButton`, cabeceras y textos del Excel, `PRODUCT_LABEL` de `OperatorRateTable`, "tours" en `BillingCharts`.

## Notas de `features/billing/voucher` (hecho)

- **Adapter nuevo `services/voucher.adapter.ts`:** historial, sugerencias, URL firmada, generar y borrar (`/api/vouchers`, la carpeta `api` no cambia) y los tours de hoy de un guía. `GenerarVoucherAdmin` debe reutilizarlo en vez de llamar a `supabase` o `fetch`.
- **Tipos comunes** (`VoucherView`, `TourOption`, `VoucherFormData`...) en `voucher/types.ts`; `SURFACE`, `OPCION_NUEVA` y `CAMPOS_VACIOS` en `voucher/constants.ts`.
- **Pendiente en `shared/domain/tours` (index):** `fetchCurrentGuideId` y `uploadTourAttachment`. Esta última hoy está planeada en `features/calendars/services/tourAttachments.adapter.ts`, pero la usan calendars (BoardDay, EventBody, TourAttachments) **y** billing, así que por la regla 2 debe vivir en `shared/domain/tours`.
- **Se importa `useAuth` de `features/auth`** (`../../auth`).
- **Textos en español fijo** (pendientes de i18n): "Historial", "Ver todos", "Volver", "Cerrar", "Abrir", "Confirmar", "Agregar radios", etc.

### Voucher de administración

- **`adminVoucher.adapter.ts`:** tablas `admin_voucher_issuers` y `admin_vouchers`, storage (bucket `vouchers`) y los endpoints `/api/vouchers/admin`. Ya sin el cast `db as SupabaseClient` (regla 8): usa `supabase` tipado, porque las tablas están en `database.types.ts`. Reutiliza `getAuthHeader`, que ahora se exporta de `voucher.adapter.ts`.
- **Cambio interno en el formulario TO:** los 7 estados sueltos de la empresa (`empresa`, `razonSocial`, ...) pasan a un solo objeto `company`. El comportamiento es el mismo.
- **`VoucherComboBox`** (compartido por el voucher de guía y el de admin) tiene ahora la prop opcional `autoFocus`: el voucher de guía la activa (como antes) y el de admin no.
- **Textos de error de `generateAdminVoucher`:** si la API devuelve un `error`, ese texto viaja en la excepción; si no, el hook usa `vouchers.messages.generationError`, igual que antes.

## Notas de `shared/domain/tours` (hecho)

- `Supabase.adapter.ts` (1460 líneas) → `shared/domain/tours/{types,period,rules,tourMapper,tours.adapter,assignments.adapter,assignableGuides.adapter,duplicateTour,radios.adapter,guideComments.adapter,providers.adapter,providerColors,TourStatusBadge,index}`. `CalendarEvent` pasa a `types.ts`; su `meta` está tipado con `TourMeta` (ver "Tipado de `meta`").
- **Sin casts:** `rpc` sin tipos, `tour_radios`, `providers` y `insert(... as never)` ya van con el cliente tipado. Excepciones: `data as unknown as TourRow[]` (fila con joins) y `p_color: color as string` en `setProviderColor` (el tipo generado no admite `null` aunque la función sí).
- **`supabase` ya no se reexporta** desde el adapter. Tienen que dejar de importarlo: `AddTourManualModal`, `AddTourPdfModal`, `EventBody`, `UseSupabaseEvents`, `Whatsapptours.adapter`, `AttachmentRequirements`, `Directory.adapter` (este último lo importa de `lib/supabaseClient`).
- **`fetchIsAdmin` eliminado:** `BoardWeek`, `DirectoryView` y `EventBody` usan `useAuth().isAdmin`.
- **Código muerto, no migrado** (nadie lo importa; confirmar con `knip`): `setToursStatusBulk`, `fetchSlotAvailabilityMap`, `slotId`, `TourSlot`, `SlotAvailabilityMap`, `SlotDayState`, `periodFromTime`, `GuideAvailabilityShift` (ahora `AvailabilityShift` de `shared/domain/availability`).
- `ProviderColor.ts` de guides **fusionado** en `providerColors.ts`: `GuideTourCard` importa `providerColor` de `shared/domain/tours`.
- `useGuideAvatars` ahora es `shared/hooks/useGuideAvatars` (default export); el acceso a Supabase está en `shared/domain/guides/guideAvatars.adapter.ts`.
- `features/calendars/services`: `boardOrder.ts` (`compareBoardTours`, `buildOperatorActivity`), `boardOrder.adapter.ts` (`saveBoardOrder`), `tourPhoto.{types,prompt,adapter}.ts` (Gemini + edge `import-tour-photo`; `parsed: any` sustituido por tipos).

## Notas de la tanda 2 de calendars (hecho)

- `Whatsapptours.adapter` → `features/calendars/services/whatsappTours.{adapter,types}.ts`. El `readError` duplicado con el de la foto pasa a `readEdgeError.ts`.
- **Prefijos de teléfono:** `shared/utils/phonePrefix.ts` (`fixPhonePrefix`: `++32`, `+0032`, `0032`, `+ 32` → `+32`). Se aplica a `leader_phone` de los overrides de WhatsApp y al teléfono leído de la foto. Si ya tienes `shared/utils/phone.ts`, puedes mover la función ahí. **La causa de raíz probablemente esté en la edge `import-tour-whatsapp` (o en el modal que antepone "+")**: pendiente de revisar cuando lleguen.
- `UseSupabaseEvents` → `hooks/useSupabaseEvents.ts` + `hooks/toursCache.ts`; la suscripción realtime sale a `shared/domain/tours/realtime.adapter.ts` (`subscribeToTourChanges`), así el hook ya no usa `supabase`.
- `TourAttachments.adapter` → `shared/domain/tours/attachments.{adapter,types}.ts` (regla 2: lo usan billing y calendars) + `shared/utils/compressImage.ts`. Sin casts: `fetchViewer`, `fetchTourGuides` (guarda de tipo en vez de `as TourGuide`), `fetchTourAttachments` y `completeTour`.
- `AttachmentRequirements.ts` → `services/attachmentRequirements.adapter.ts` + `hooks/useAttachmentRequirements.ts`.
- **Seguridad:** `readToursFromImage` (`tourPhoto.adapter.ts`) llama a Gemini desde el navegador con `VITE_GEMINI_API_KEY`: esa clave queda dentro del JS publicado. El Consultor sí va por la edge `gemini-proxy`. Pendiente: pasar la foto también por una edge.

## Notas de la tanda 3, parte 1 (tablero: piezas pequeñas)

- **Hecho:** `SortableTour`, `NoGuideCorner`, `GuideCard` en `features/calendars/board/`. Código idéntico al original; no hacía falta partirlos.
- **Pendiente de esta parte:** `CalendarHeader` y `MobileHeader` (hechos en la parte 3).
- **Textos en español fijo (pendientes de i18n, namespace `boardDay`):** `aria-label="Sin guía asignado"` (`NoGuideCorner`) y las insignias de `GuideCard` ("Confirmado", "Pendiente", "Rechazó", "Cancelado", "No confirmado").
- **`GuideCard` exporta `GuideCardStatus`:** al migrar `BoardDay`, `BoardWeek` y `GuideAvailabilityPanel`, importarlo de `./GuideCard`.
- **Regla de trabajo para solapes:** si migrar algo exige añadir código a un archivo que ya tiene contenido y yo no lo tengo, se avisa y se pasa el archivo actual antes de tocarlo. No se sobrescribe.
- **Regla de entrega:** cada paso incluye el mapa actualizado (`MAPA<N>.md`), **completo** (no un parche), para que no quede desfasado.

## Notas de la tanda 3, parte 2 (BoardDay, BoardWeek, BoardMonth)

- **Archivos nuevos:** en `board/day/`, `types.ts`, `helpers.ts` (`periodOf`, `guideEntries`), `GuideBubble.tsx` y `ActionToast.tsx`.
- **`BoardWeek` y `BoardMonth` no se parten:** 385 y 182 líneas, se leen bien enteros. Cambios: imports, `fetchIsAdmin` → `useAuth().isAdmin` (quitado el `useEffect`) y `pad`/`getTodayStr` desde `shared/utils/date`.
- **`day/GuideBubble.tsx`** es el `GuideAvatar` local de BoardDay (círculo de 20 px con foto o inicial). Se renombró para no confundirlo con `shared/ui/GuideAvatar`, que es otro componente.
- **`day/ActionToast.tsx`** es el toast propio de BoardDay copiado tal cual. **Pendiente de comprobar:** si `shared/ui/ActionToast` tiene la misma API (`toast`, `onClose`) y el mismo aspecto, sustituirlo y borrar éste.
- **`boardDates.ts`:** eliminado (ver "Limpieza de `boardDates`").
- **Imports que hay que comprobar (con `tsc`)** en `shared/domain/tours` (index): `fetchCurrentGuideId`, `respondToAssignment`, `normalizePeriod`, `periodShortLabel`, `isTourWithoutGuide`, `eventProviderColor`, `eventProviderGradient`, `providerCardStyle`, `TourStatusBadge` y los tipos `CalendarEvent`, `GuideRef`, `SlotAssignment`, `TourPeriod`. `fetchCurrentGuideId` figuraba como pendiente de añadir al index.
- **Otros imports:** `LanguageFlag` (default) y `hasLanguageFlag` (con nombre) de `shared/ui/LanguageFlag`; `useGuideAvatars` (default) de `shared/hooks/useGuideAvatars`; `useAuth` de `features/auth`; `AddTourMenu` de `../../add-tour/AddTourMenu`; `buildOperatorActivity`/`compareBoardTours` de `services/boardOrder` y `saveBoardOrder` de `services/boardOrder.adapter`.
- **Quitados** los comentarios "Ajusta la ruta si la carpeta de EventBody se llama distinto" y "Ajusta la ruta a donde tengas el hook de avatares": ya no aplican.
- **Comprobado:** sin nombres sin definir ni imports sin usar, y ninguna línea del código original se pierde (solo cambian imports, `export` y nombres). **No** se comparó el render: probar a mano día, semana (arrastrar para reordenar, como admin) y mes.
- **Textos en español fijo** (pendientes de i18n): `aria-label="Cerrar"` en `ActionToast` y `RejectModal`; el `alert("No se pudo guardar el orden")` de `BoardWeek`.

## Notas de la tanda 3, parte 3 (CalendarView, panel de guías, cabeceras)

- **Con esto el tablero queda completo** (día, semana, mes, cabeceras, panel de guías, `CalendarView`). `MonthSheet` sigue aparte.
- **`CalendarView`:** el código es el mismo; se sacaron a archivos propios las fechas (`calendarDates.ts`), los filtros (`useCalendarFilters.ts`) y la llegada desde notificación (`useOpenTourFromIntent.ts`, con sus `ref` y temporizador tal cual). Sigue exportando el tipo `CalendarView` y el componente por defecto.
- **`GuideAvailabilityPanel`:** la lógica pasa a funciones puras en `dayGuides.ts` (`groupGuidesByPeriod`, `coveredHalves`, `availableGuideCards`, `indexAvailability`, `assignedLabel`, `getAssignment`, `formatDay`) y el hook `useDayGuides.ts` las une con la consulta de disponibilidad. Reutiliza `PERIOD_ORDER`, `periodOf` y el tipo `Period` de `board/day/` en vez de redefinirlos.
- **`CalendarHeader` y `MobileHeader`:** sin cambios de código. No se unificaron los tres selectores repetidos de `CalendarHeader` ni `getWeekDates` de `MobileHeader` (hay otro, algo distinto, en `BoardWeek`): se puede hacer más adelante.
- **Imports que hay que comprobar (con `tsc`):**
  - `shared/domain/tours` (index): `OFFICIAL_CITIES_FROM`, `periodLabel`, `CalendarEvent`, más los de la parte 2.
  - `shared/domain/availability` (index): `fetchGuidesAvailabilityForDate`, `DayGuideAvailability`, `AvailabilityShift`.
  - `useSupabaseEvents` (con nombre) de `features/calendars/hooks/useSupabaseEvents`.
  - `useNavigationIntent` de `features/notifications`.
  - `EventPage` de `../events/EventPage` y `MonthSheet` de `./month-sheet` (índice): ya migrados en las tandas 4 y 8.
  - `AddTourMenu` de `../add-tour/AddTourMenu` y `CollapsibleSection` (default) de `shared/ui/CollapsibleSection`.
- **Comprobado:** sin nombres sin definir ni imports sin usar y sin pérdida de líneas respecto a los originales. **No** se comparó el render: probar a mano filtros, cambio de vista, llegada desde una notificación con tour y el panel lateral de guías.
- **Textos en español fijo (pendientes de i18n):**
  - `CalendarView`: "Error cargando eventos", "Reintentar", "Cargando eventos...".
  - `calendarDates.ts`: `formatHeaderLabel` usa `es-ES` siempre.
  - `dayGuides.ts` / `GuideAvailabilityPanel`: "Guía lead", "Back-up N", "Disponible…", "Bloqueado", "Sin disponibilidad marcada", "Guías asignados…", "Ningún guía asignado.", "Guías disponibles", "Sin operador", "Sin tipo", `es-ES` en `formatDay`.
  - `MobileHeader`: `es-ES`, `DAY_LABELS_SHORT`, `WEEK_INITIALS`, aria "Anterior"/"Siguiente".
- **Fechas repetidas:** `pad`/`getTodayStr` vienen de `shared/utils/date`; `getWeekDates` sigue en `BoardWeek` y `MobileHeader` (versiones algo distintas: la de `BoardWeek` acepta cadena vacía).

## Notas de la tanda 4 (MonthSheet)

- **Hecho:** la hoja del mes completa en `features/calendars/board/month-sheet/` (25 archivos, el mayor `columns.tsx` con 271 líneas) y `shared/ui/{ModalShell,ConfirmModal}`. `CalendarView` ya encuentra `./month-sheet`.
- **Cómo está partido:** `index.tsx` solo compone (barras + tabla + selector + modales + aviso). `useMonthSheet.ts` conecta seis hooks, cada uno con una sola responsabilidad: `useMonthRows` (filtros, estadísticas y filas ordenadas), `useRowSelection` (casillas y rangos con Mayús), `useSheetEditing` (celda activa, editor, teclado y selector de guía), `useSheetActions` (guardar celda, duplicar, borrar y editar, con sus confirmaciones), `useSheetFeedback` (spinner, verde al guardar y aviso) y `useHorizontalScrollbar` (la barra propia de abajo). `useHiddenColumns` guarda la elección de columnas en localStorage.
- **`useSheetActions` es `.tsx`** (excepción a "hooks = `.ts`") porque los textos de los avisos de duplicar y borrar llevan JSX.
- **Sin casts ni `any`:** `UpdateTourFn` (que vivía en `EventPage`) se sustituye por `TourUpdateInput` del index de tours; desaparecen `asPatch` (`as unknown as`) y `Meta = Record<string, any>`. Las columnas devuelven un `TourUpdateInput` y `bruCol` recibe una función que lo construye (antes una clave calculada).
- **`TourMeta` ya no es provisional:** vive en `shared/domain/tours/types.ts` (ver "Tipado de `meta`"). `month-sheet/types.ts` solo re-exporta `SlotMetaKey`.
- **Supabase:** ninguna llamada directa. Solo `duplicateTour`, `deleteTours`, `fetchVisibleGuides` y `fetchAssignableGuideIds` del index de `shared/domain/tours`.
- **`shared/ui/ModalShell` y `ConfirmModal`** (estaban reservados y vacíos; nadie los importaba). `ModalShell` también exporta `BTN_WHITE` y `BTN_BLACK` (botones del pie). `features/auth/login/ModalShell.tsx` es otro, local y distinto: no se tocó.
- **Fechas:** usa `pad` y `getTodayStr` de `shared/utils/date` (el `todayStr()` original da lo mismo). `board/boardDates.ts` era un duplicado exacto y se eliminó (ver "Limpieza de `boardDates`").
- **Reglas de arquitectura:** 3 niveles bajo `features/` (`calendars/board/month-sheet`), `useAuth` por el `index` de `features/auth`, ningún archivo pasa de 300 líneas.
- **Comprobado:** `tsc` con los tipos de React 18 **y** 19: 0 errores en `month-sheet` y `shared/ui` nuevos (`CalendarView` encaja con `updateEvent`, `assignGuide` y `unassignGuide`); los 101 textos y clases del original siguen presentes; formato prettier. **No** se probó la interfaz: revisar a mano editar una celda (Enter, Tab, Esc, escribir encima), el selector de guía, Mayús para rangos, Duplicar / Editar / Borrar, cancelar un tour (pide confirmación), ocultar columnas (se recuerda al recargar), la barra de scroll de abajo, que al abrir un mes baje a hoy y la vista de solo lectura sin ser admin.
- **Detectado en el zip, sin tocar:** `useSupabaseEvents.ts`, `toursCache.ts` y `useAttachmentRequirements.ts` están en `shared/hooks/`, pero sus imports (`../services/…`, `../../../shared/…`) y el de `CalendarView` (`../hooks/useSupabaseEvents`) solo funcionan desde `features/calendars/hooks/`, que es donde el mapa los pone. Con los tres en su sitio, el único error de `CalendarView` es `EventPage` (ya migrado en la tanda 8).
- **Textos en español fijo** (pendientes de i18n, namespace `monthSheet` si se traduce): toda la hoja, incluidas las etiquetas de columnas, avisos y modales; `es-ES` fijo en `monthTitle` y `fmtDate`.
- **Candidatos a `shared/`:** `norm` (quitar tildes y minúsculas, en `month-sheet/helpers.ts`) → `shared/utils/text.ts` cuando se llene. `PERIOD_ORDER` de la hoja difiere del de `board/day/constants.ts` (guarda además `EXTRA1` y `EXTRA2`): no se unificaron.
- **`EventPage`:** cuando se migre, su `UpdateTourFn` puede ser `(id: string, data: TourUpdateInput) => Promise<void>`, igual que la prop `onUpdate` de la hoja.

## Limpieza de `boardDates` (hecho)

- `board/boardDates.ts` duplicaba `pad` y `getTodayStr` de `shared/utils/date.ts`. `BoardDay` (`day/index.tsx`), `BoardWeek`, `BoardMonth`, `CalendarView` y `MobileHeader` ya importan de `shared/utils/date`.
- **Borrar `board/boardDates.ts`** (comprobar antes que `Select-String -Pattern "boardDates"` no devuelve nada). Si salta algún import, apuntarlo a `shared/utils/date`.
- `getWeekDates` sigue duplicado en `BoardWeek` y `MobileHeader`. Pendiente opcional.

## Tipado de `meta` (hecho)

- **`TourMeta` y `SlotMetaKey`** viven ahora en `shared/domain/tours/types.ts` (y salen por su `index`). `CalendarEvent.meta` es `TourMeta`. Las claves salen de lo que construye `adaptTours` (`tourMapper.ts`), no solo de lo que lee la hoja. Todas son opcionales porque hay sitios que mezclan un `meta` parcial (`{ ...e.meta, boardOrder }` en `BoardWeek`).
- **Claves nuevas respecto al `TourMeta` provisional:** `source`, `providerColorHex`, `providerColorBruselas`, `providerGradient`, `providerGradientBruselas`, `noTime`, `endTime`, `tourType`, `language`, `sheetExtra`, `boardOrder`, `tourGuides`. `period` pasa de `string | null` a `TourPeriod`.
- **Quitado de `CalendarEvent.meta`:** `guide`, `platform`, `reservations` y la firma abierta `[key: string]: unknown`. `adaptTours` no rellena ninguno; `platform` y `reservations` eran restos de las OTAs, que son del otro proyecto y no existen aquí. También se quitó de la cabecera de `types.ts` la frase "No hay columnas OTA separadas".
- **Si `tsc` protesta** por una clave que no existe en `meta`, es que algún archivo sin migrar lee algo que `adaptTours` no pone: o se añade a `adaptTours` y a `TourMeta`, o se corrige la lectura.
- **Index de `shared/domain/tours`:** debe exportar `TourMeta` y `SlotMetaKey`. Si el `index.ts` usa `export * from "./types"` ya está; si lista nombres, añadirlos. **Con el `index.ts` que me pasaste en la tanda 9 todavía no están: añadirlos al `export type { ... } from "./types"`.**
- **`month-sheet/types.ts`:** quita `TourMeta`; `BruMetaKey` pasa a ser un `Extract<keyof TourMeta, ...>`; re-exporta `SlotMetaKey` para `constants.ts`, `columns.tsx`, etc. Cuando nadie importe `SlotMetaKey` desde `./types`, borrar el re-export. `helpers.ts`: `metaOf` ya no hace cast.
- **`consultor`:** `agenda.ts`, `context.ts`, `TourCard.tsx` y `AssignCard.tsx` sin `any` ni `eslint-disable`. `cardColor(meta.providerId as string)` en `TourCard` conserva su cast (no se vio la firma de `cardColor`).
- **Casts que quedan por limpiar** (siguen compilando, se limpian después): en `board/day/index.tsx` (`tourGuides as { id: string }[]`), en `board/BoardWeek.tsx` (`EventCard` y `periodOf` leen `meta?.x as ...`), y en los archivos aún por migrar que lean `meta`: `guides/*` (`GuideTourCard`), `directory/*`. `EventBody`, `EventPage`, `GuidePickerModal` y `add-tour/*` ya leen `meta` tipado.
- **No se comprobó con `tsc`:** `city` está tipado `string | null` sin ver el retorno de `normalizeCity`; si es otro tipo, ajustar en `TourMeta`.

## Notas de la tanda 5 (add-tour: menú, foto y WhatsApp)

- **Hecho:** `add-tour/AddTourMenu.tsx`, `add-tour/photo/` (11 archivos), `add-tour/whatsapp/` (11 archivos) y `add-tour/formatDay.ts`. El mayor es `photo/index.tsx` con 327 líneas; ningún archivo pasa de 330.
- **`AddTourMenu`:** código idéntico; solo cambian los imports: `./upload-document`, `./manual`, `./pdf`, `./photo`, `./whatsapp` (índices por carpeta). Ya existen las tres carpetas (tandas 6 y 7).
- **`photo/`:** `index.tsx` (vista) + `usePhotoImport.ts` (estado y acciones) + `PhotoRow`, `RejectedRow`, `EditPhotoModal` (los previstos) + nuevos: `PreviewHeader.tsx` (chips y avisos de lectura), `NewInDbPanel.tsx` (guías y tipos nuevos, el bloque verde), `types.ts` (`Step`, `Item`), `constants.ts`, `helpers.ts` (`isEdited`, `typeKey`, `errText`). `useSimilar` pasa a llamarse `applySimilar` (no es un hook). Sin llamadas a Supabase: ya usaba el adapter.
- **`whatsapp/`:** `index.tsx` + `useWhatsappImport.ts` + `PreviewRow`, `SummaryChips`, `EditTourModal` (los previstos) + nuevos: `ResultView.tsx` (paso 3), `types.ts`, `constants.ts`, `helpers.ts` (`matchLeader`, `isClub60Type`, `fieldLabel`).
- **Regla 6:** la consulta de `providers` y `tour_leaders` (guías de Visolume) sale del modal a `fetchVisolumeLeaders()` en `services/whatsappTours.adapter.ts`. Devuelve `[]` si no hay proveedor Visolume, igual que antes.
- **Único cambio de lógica:** en `EditTourModal` de WhatsApp el original llamaba a `onSave(...)` **dos veces seguidas** (copia repetida); ahora una sola. El resultado es el mismo porque guardar es idempotente.
- **`WhatsappRowOverride`** ya no se exporta desde el modal: `whatsapp/types.ts` lo deriva de `WhatsappOverrides[number]` (adapter / `whatsappTours.types.ts`). Se quitó el comentario "⚠️ el 3.er parámetro es nuevo": el adapter ya lo envía; **comprobar que la edge `import-tour-whatsapp` acepta `overrides`**.
- **`formatDay`** estaba copiado en los dos modales (y lo usarán pdf y upload-document): vive en `add-tour/formatDay.ts`. Candidato a `shared/utils/date.ts` cuando se toque ese archivo (hay otros formateadores de día con `es-ES`).
- **Imports que hay que comprobar (con `tsc`):** `tourPhoto.types` debe exportar `PhotoField`, `PhotoNewLeader`, `PhotoPreviewRow`, `PhotoRejectedRow`, `PhotoConfirmResult`, `PhotoPreview`, `PhotoReadResult`, `PhotoTour`; `whatsappTours.types` debe exportar `WhatsappRowAction`, `WhatsappPreviewRow`, `WhatsappPreview`, `WhatsappConfirmResult`, `WhatsappOverrides` (con índice numérico). No se vieron esos dos archivos.
- **Casts que quedan:** `WhatsappPreviewRow as unknown as Record<string, unknown>` (en `EditTourModal`, para leer campos por clave) y `as ViewRow[]` en `useWhatsappImport.ts`. Se quitan cuando se vea `whatsappTours.types.ts`.
- **`nameWords`** (WhatsApp) es parecido a `norm` de `month-sheet/helpers.ts` pero además quita signos: no se unificaron. Candidato a `shared/utils/text.ts`.
- **Seguridad (ya apuntado):** `readToursFromImage` sigue llamando a Gemini desde el navegador con `VITE_GEMINI_API_KEY`.
- **`shared/domain/tours/index.ts`:** ahora exporta `TourMeta` y `SlotMetaKey` (faltaban tras el tipado de `meta`). _(Ver aviso en "Tipado de `meta`": el `index.ts` actual del proyecto no los tiene.)_
- **Comprobado:** sintaxis TypeScript de los 23 archivos y sin nombres sin definir ni imports sin usar. **No** se comprobó con el proyecto real (`tsc`) ni el render: probar a mano foto (elegir imagen, leer, editar fila, añadir guía nuevo, aceptar tipo nuevo, confirmar) y WhatsApp (pegar, revisar, editar, emparejar guía "En BD", importar, estado del Sheet).
- **Textos en español fijo** (pendientes de i18n): todos los de los modales y del menú (`"Añadir tour"`, `"Cargar documento"`, etc.), `es-ES` en `formatDay`.

## Notas de la tanda 6 (add-tour: PDF y documento)

- **Hecho:** `add-tour/pdf/` (12 archivos), `add-tour/upload-document/` (11), los dos adapters de edge con sus tipos (4) y `add-tour/helpers.ts`. El mayor es `pdf/EditDayModal.tsx` con 283 líneas.
- **Cómo está partido:** cada modal es un `index.tsx` que solo compone, un hook con el estado y las acciones (`usePdfImport`, `useDocumentImport`) y un archivo por paso o pieza visual (`FileStep`, `PreviewPanel`, `ResultView`, `NewLeadersPanel`...). El hook decide, el componente pinta.
- **Regla 6:** las llamadas `supabase.functions.invoke` salen de los modales. `services/pdfTours.adapter.ts` expone `readPdfTours`, `previewPdfTours` y `confirmPdfTours`; `services/documentTours.adapter.ts` expone `previewDocument`, `previewDocumentRows`, `addDocumentLeaders` y `confirmDocument`. Los dos reutilizan `readEdgeError`, que sustituye al `callEdge` y al `readError` que cada modal traía copiado (mismo mensaje de error). `confirmDocument` lanza juntos los errores que devuelva la edge, igual que antes.
- **Un archivo modificado (con contenido):** `add-tour/formatDay.ts` recibe un segundo parámetro opcional, `formatDay(iso, withYear = false)`. El modal de PDF muestra el año ("Lunes 30 de noviembre de 2026") y lo llama con `true`; foto, WhatsApp y documento siguen llamándolo igual y no cambian.
- **`add-tour/helpers.ts`:** `errText` y `fileToBase64`, que estaban copiados en los dos modales. `photo/helpers.ts` ya tiene su propio `errText`: puede pasar a este cuando se quiera (toca un archivo ya hecho, no se hizo).
- **Sin cambios de lógica.** Detalles: `useSimilar` pasa a llamarse `applySimilar` (no es un hook, y el prefijo `use` confundía a la regla de hooks); se quita la variable `count` del modal de PDF, que se calculaba y no se usaba; el modal de documento ya no recibe el `ChangeEvent`, sino el `File` (`handleFile(f)`); si falla la lectura del archivo, el modal de documento ahora muestra "No pude leer el archivo." en vez de "Error leyendo el archivo.".
- **`fixPhonePrefix` no se aplicó** a estos dos modales: el original no lo hacía y cambiaría lo que se envía a las edge. Si los teléfonos de PDF o Excel también llegan con `++32` o `0032`, se aplica en los dos adapters (una línea cada uno).
- **Comprobado:** `tsc` con los tipos de React 18 y 19: 0 errores en los 28 archivos; más de 150 textos y clases del original siguen presentes; formato prettier. **No** se probó la interfaz.
- **A probar a mano, PDF:** elegir un PDF y una imagen; cambiar agenda, operador e idioma antes de leer; Continuar; en la vista previa editar un día (guardar, restaurar, quitar), cambiar el código de expediente y "Aplicar a los IDs", añadir un día que falte y cambiar de agenda (recalcula); Confirmar y mirar el resumen (con y sin el Sheet).
- **A probar a mano, documento:** subir un `.xlsx` de Bespoke y otro de EME; con varias hojas, cambiar de hoja; cambiar la agenda en la vista previa (recalcula todas las hojas); añadir un tour leader, "Añadir todos los guías" y "Usar «…»"; editar y quitar filas; comprobar que Confirmar sigue bloqueado mientras queden guías nuevos sin añadir.
- **Imports que comprobar:** `AddTourMenu` importa `./pdf` y `./upload-document` por su `index.tsx` (export por defecto, con los nombres `AddTourPdfModal` y `UploadTourDocumentModal`, igual que antes).
- **Constantes repetidas:** `PX` (márgenes móviles) y los `ACTION_BADGE` están en la `constants.ts` de cada carpeta (photo, whatsapp, pdf y upload-document). Candidatos a un `add-tour/constants.ts` cuando se toquen las otras dos.
- **Textos en español fijo** (pendientes de i18n, como el resto): todos los de los dos modales, `es-ES` en `formatDay`.

## Notas de la tanda 7 (add-tour: alta manual)

- **Hecho:** `add-tour/manual/` (18 archivos) y `services/quickCreate.{adapter,types}.ts`. Ningún archivo pasa de 180 líneas.
- **Cómo está partido:** `index.tsx` compone; `useAddTourForm` lleva el estado; `useTourLists` carga las listas y hace "buscar o crear"; `useTourOptions` calcula sugerencias; `saveTour` guarda; `TourFormFields` ordena los bloques del formulario.
- **Regla 6:** las consultas a `providers`, `tour_operators`, `tour_leaders`, `tours` y la llamada a la edge del Sheet están en `quickCreate.adapter.ts`.
- **Sin cambios de lógica.** La fecha de hoy usa `getTodayStr` de `shared/utils/date`; las filas a insertar van tipadas con `database.types`.
- **Comprobado:** `tsc --strict` con sustitutos de `shared/`, `lib/` y `database.types` (solo `tours/types.ts` era el real), y formato prettier. **No** se probó la interfaz.
- **A comprobar con el proyecto real:** `supabase` como export con nombre de `lib/supabaseClient`; `getTodayStr`; `LanguageFlag` exporta `LANGUAGE_OPTIONS` y `hasLanguageFlag`.
- **A probar a mano:** tour con proveedor, operador y guía nuevos; Visolume (idioma bloqueado, Sheet); Bespoke Brujas y Bruselas (columnas extra); Club de los 60 (2 tours y repetido); ID duplicado.
- **Visto en el original, sin tocar:** si se elige Bespoke + Bruselas y luego se cambia a otro proveedor, la ciudad sigue en "Bruselas" y al guardar el punto de encuentro vacío pasa a "Bargeplein".
- **Pendiente:** `appendTourToSheet` lee el error de la edge por su cuenta; puede pasar a `readEdgeError`. `norm` de `manual/helpers.ts` es candidato a `shared/utils/text.ts`.

## Notas de la tanda 8 (events, parte 1)

- **Hecho:** `events/` (`EventPage`, `EventHeader`, `GuidePickerModal`, `GuideBillingPanel`, `TourAttachments` y sus piezas) y `shared/hooks/useIsMobile.ts` (corte de 767 px; el `useIsDesktop` de `NotificationBell` usa 1024, no se unificaron).
- **Para `event-body` (tanda 9, ya hecha):** `EventPage` importa `./event-body` (export por defecto, mismas props). `RadioDraft` y `TourFormState` se importan de `events/types.ts`; `useTourBillingPreview` de `events/useTourBillingPreview`; `TourBillingPreview` también.
- **`UpdateTourFn`** usa `TourUpdateInput`. `meta` se lee tipado; se quitó la lectura de `meta.provider_id`, que `adaptTours` no rellena.
- **Sin cambios de lógica.**
- **Comprobado:** `tsc --strict` con sustitutos de `shared/`, `auth`, `services` y `event-body` (solo `tours/types.ts` era el real). **No** se probó la interfaz.
- **A comprobar:** `hooks/useAttachmentRequirements.ts` aparece vacío; el tipo `AttachmentRequirements` debe exportarlo `services/attachmentRequirements.adapter.ts`. El `index.ts` de `shared/domain/tours` no exporta `TourMeta` ni `SlotMetaKey`.
- **A probar a mano:** editar y guardar un tour (Brujas y Bruselas), radios, periodo, cancelar, reactivar, eliminar; selector de guía con filtros; facturación del guía (alcance y tarifa manual); subir, cambiar y quitar adjuntos; finalizar tour; vista móvil.

## Notas de la tanda 9 (events: `event-body`)

- **Hecho:** `events/event-body/` (28 archivos) y tres adapters en `features/calendars/services/`: `eventBody.adapter.ts` (datos de referencia para editar y guías ocupados en otros tours), `guideInvite.adapter.ts` (invitación al guía e invitaciones ya enviadas) y `tourBriefings.adapter.ts` (briefing: tabla y storage). Con esto `features/calendars` queda completo. El mayor es `TourInfoSection.tsx` (408 líneas: bajo el máximo de 500, sobre el objetivo de 300).
- **Cómo está partido:** `index.tsx` (211 líneas) solo compone. Los datos viven en hooks: `useReferenceData` (guías, proveedores, operadores, guías correo; solo admin), `useGuideAvailability` (disponibles y ocupados en otros tours), `useTourFiles` (adjuntos y "finalizado"), `useInviteSent`, `useCurrentGuideId`, `useBriefingFiles`. `TourInfoSection` es la columna izquierda y `GuidesSection` la derecha.
- **Regla 6:** ya no queda ninguna llamada a `supabase` ni a edge functions dentro de `event-body`.
- **Regla 8:** desaparecen `supabase as unknown as SupabaseClient`, `g as unknown as GuideFull[]`, `form as unknown as {date}`, `as typeof f` y los casts de `meta`. El `error as { context }` de la edge se sustituye por `FunctionsHttpError`.
- **`fetchIsAdmin` eliminado:** `useAuth().isAdmin`. `EventBody` ya no importa `supabase` del adapter de tours.
- **Cambios menores:** `SLOTS` ya no lleva `metaKey` (se lee por puesto); se añadió `cancelled` a efectos que no lo tenían; `GuideSlotRow` separa el puesto libre en `GuideSlotEmpty`.
- **Iconos:** `WalkieTalkieIcon.tsx` y `WhatsAppIcon.tsx` (prop `size`) entregados en `shared/ui/`: copiarlos solo si estaban vacíos.
- **A comprobar con `tsc`:** `TourMeta`/`SlotMetaKey` sin exportar en el `index` de tours; claves de `meta` leídas (`sheetSource`, `leaderPhone`, `operatorName`, `tourLeaderName`, `assignments`, `guideLead`, `backup1..3`, `status`, `providerName`, `operatorId`, `providerId`, `language`, `city`); `PickerGuide` importado de `../GuidePickerModal` (si se movió a `guidePicker.ts`, ajustar); `tour_briefings` en `database.types.ts` (si falta, regenerar tipos); el tipo inferido del select de `guides` debe encajar con `GuideRef`/`PickerGuide`; `AttachmentRequirements` exportado por su adapter; `normalizePeriod(event.meta?.period)` sin el cast.
- **Textos en español fijo (pendientes de i18n):** `Radios`, `Briefing`, `Comentario interno`, avisos y errores de briefing, `NotesModal`, `RadioGuidePicker`, `RadiosRow`, `es-ES` en fechas de briefing y comentarios. El adapter de briefing lanza mensajes en español y `guideInvite.adapter` usa `i18next` para su error (como el original).
- **Candidatos a `shared/`:** `norm` de `RadioGuidePicker` → `shared/utils/text.ts`; `formatPhoneDisplay` y `phoneToWhatsappDigits` → `shared/utils/phone.ts`.
- **A probar a mano:** editar y guardar un tour (Brujas y Bruselas); radios; briefing (subir varios, uno inválido, quitar); asignar, quitar, confirmar y rechazar guía, y enviar invitación; selector de guía con disponibilidad, lead y back-up ocupados en otro tour; finalizar y revisión de fotos; comentario interno como admin y como guía; vista móvil.

## Notas de la tanda 10 (guides: detalle y lista)

- **Hecho:** `guides/detail/` (33 archivos), `guides/list/` (`GuidesView`, `GuidesToolbar`, `useGuidesData`, `useGuideReorder`, `useMyGuideId`, `guideOrder`), `guides/{types,index}.ts` y `guides/services/{guides,guideDetail}.adapter.ts`. El mayor es `detail/index.tsx` (275 líneas). **`GuidesView` y `detail` no compilan hasta la tanda 11**: dependen de `GuideButton`, `GuideTierColumn`, `GuideTiers`, `DraggableGuide` y `GuideTourCard`, que están pendientes (y no los tengo).
- **Cómo está partido (detalle):** `index.tsx` solo compone. Estado en hooks: `useGuideProfile` (guía, rol, guardado), `useProfileEditor` (edición del bloque principal y de las cajas naranjas), `useMonthNavigation`, `useGuideMonthAvailability`, `useGuideMonthTours`, `useGuideNotes`, `useGuideMonthStats`, `useLongPress`, `useNoteBubble`. Visual: `ProfileCard` (+ `ProfileFields`), `GuideNotesBoxes`, `AvailabilityHeader`, `MonthCalendar` (+ `DayCell`), `MonthNotesSection`, modales y `TourEventView`.
- **Cómo está partido (lista):** `guideOrder.ts` son funciones puras (agrupar por categoría, filtrar por nombre, planear un movimiento, estado optimista). `useGuideReorder` guarda el orden y vuelve atrás si falla. `GuidesView` queda en 209 líneas.
- **Regla 6:** todo Supabase de `guides` sale a `services/guides.adapter.ts` (lista, categorías y orden, perfiles) y `services/guideDetail.adapter.ts` (guía + rol y foto, actualizar guía, cambiar rol). **Excepción temporal:** `fetchGuideTours`, que vive dentro de `GuideTourCard.tsx`; pasará a `services/guideTours.adapter.ts` en la tanda 11.
- **Regla 8:** adiós a `data as Guide` / `data as Guide[]`. `Guide` se deriva de `Database["public"]["Tables"]["guides"]["Row"]`; `tier` (que la BD guarda como texto) se valida en `toGuide` contra `TIER_IDS`, así que un valor desconocido cuenta como "sin categoría". `avatar_url` no es columna de `guides`: viene de `profiles`.
- **Sin cambios de lógica**, salvo detalles: el formulario del perfil se rellena al pulsar Editar/Cancelar (antes también al cargar, redundante); `onSelectTour` del detalle (ya no se usaba) se eliminó; `useIsMobile`, `WalkieTalkieIcon` y `WhatsAppIcon` pasan a `shared`; los dos `useState` de arrastre y `justDragged` viven en `useGuideReorder`.
- **Duplicados con `shared` (no unificados):** `LanguageChip` (con su mapa de banderas de flagcdn) frente a `shared/ui/LanguageFlag`; `formatPhoneForWhatsApp` (antepone `32` si no hay `+`) frente a `shared/utils/phone`; `normalizeText` de `guideOrder.ts` frente a `shared/utils/text`; `WhatsAppIcon` de `shared` (dibujo del `event-body`) difiere ligeramente del dibujo que tenía el detalle.
- **Imports que hay que comprobar (con `tsc`):**
  - `features/calendars` (index): `EventPage`, `useSupabaseEvents` (hoy solo exporta `CalendarView`).
  - `features/metrics` (index): `fetchGuideMonthStats`, tipo `GuideMonthStats` (metrics sin migrar).
  - `features/availability` (index): `AvailabilityPickerModal`, `DayNoteModal`.
  - `shared/ui/Avatar` y `shared/ui/Card`: **export por defecto** (hoy salen de `MetricsBlocks`).
  - `shared/domain/availability` (index): `fetchAvailabilityForRange`, `fetchNotesForRange`, `saveDayNotes`, `GuideAvailability`, `AvailabilityStatus`.
  - `shared/utils/date`: `pad`, `getTodayStr` (se asume la misma fecha local `YYYY-MM-DD` que el `getTodayString` original).
  - `types/database.types`: `Database`; la tabla `guides` con `tier`, `sort_order`, `radio_quantity`, `fixed_days`, `notes`, `user_id`, `created_at`; `profiles` con `role` y `avatar_url`. Si falta una columna, regenerar tipos.
  - `features/notifications` (index): `useNavigationIntent` con `target.view === "guias"` y `target.guideId`.
- **Detalle heredado del original:** para un guía (no admin), `useMyGuideId` arranca con `myGuideLoading = false`, así que el primer render puede enseñar un instante "No se encontró tu perfil de guía" antes de que empiece la carga. Sin tocar; se arregla poniendo `true` como valor inicial cuando no es admin.
- **Textos en español fijo (pendientes de i18n):** todos (cajas naranjas, calendario, modales, mensajes de error), `es-ES` en `DayEventsModal`, `MESES` y `DIAS` en `constants.ts`.
- **A probar a mano (detalle):** como admin y como guía; editar perfil (nombre, email, teléfono, ciudad, idiomas) y guardar/cancelar; cambiar rol Guía/Admin; activar radios y subir/bajar la cantidad; editar Días fijos y Notas; cambiar de mes; añadir disponibilidad y bloquear fechas; añadir nota desde el botón, desde la lista de notas del mes y con pulsación larga en móvil; burbuja de nota en escritorio; modal del día en móvil; abrir un tour desde una tarjeta y volver (conserva el mes y recarga las tarjetas).
- **A probar a mano (lista):** buscar por nombre (columnas sin coincidencias se ocultan); arrastrar a otra categoría, sobre otra tarjeta y dentro de la misma; que el orden se guarde y que, si falla, vuelva atrás con aviso; que soltar no abra el detalle; llegada desde una notificación de disponibilidad; un guía ve directamente su perfil.

## Notas de la tanda 11 (guides: resto de la lista)

- **Hecho:** `list/{DraggableGuide,GuideTierColumn,GuideTiers,GuideButton,GuideTourCard}.tsx`, `list/GuideDragHandle.ts` y `services/guideTours.adapter.ts`.
- **Sin cambios:** `DraggableGuide`, `GuideDragHandle`, `GuideTierColumn` y `GuideTiers`.
- **Regla 6:** `fetchGuideTours` y los tipos `GuideCalendarTour`, `GuideTourRole` y `GuideTourPeriod` viven en el adapter. `GuideTourCard` reexporta los tipos.
- **`GuideButton`:** usa `shared/ui/WalkieTalkieIcon`.
- **Cambios en archivos ya llenos:** import en `detail/useGuideMonthTours.ts`; `TourMeta` y `SlotMetaKey` en `shared/domain/tours/index.ts`.
- **Banderas:** se usa un diccionario, no imágenes. `GuideTourCard` todavía importa `spainFlag.png`: cambiarlo.
- **Pendiente:** el detalle depende de `metrics`, `shared/ui/{Avatar,Card}` y los `index.ts` de `calendars` y `availability`.

## Notas de la tanda 12 (metrics)

- `MetricsBlocks.tsx` dividido en `components/`, `hooks/`, `constants.ts` y `monotonePath.ts`. `Card` y `Avatar` en `shared/ui` (export por defecto).
- `components/CollapsibleSection` es propio de métricas (distinto del de `shared/ui`).
- `services/metrics.adapter.ts`: el original con el import de `supabase` ajustado.
- `features/calendars/index.ts` estaba vacío: ahora exporta `CalendarView`, `EventPage` y `useSupabaseEvents`.

## Notas de la tanda 13 (directory)

- **Hecho:** 12 archivos originales → 25 en `features/directory` (ver tabla). `tsc` estricto (`noUnusedLocals`) sin errores contra mi copia de `database.types.ts`.
- **Adapter sin cast del cliente:** el original usaba `supabase.rpc.bind(supabase) as unknown as UntypedRpc`. Ahora usa `supabase.rpc` tipado: todas las RPC del directorio existen en los tipos generados.
- **`Json` sin `as`:** las RPC devuelven `Json`. `services/directory.parsers.ts` lo estrecha con comprobaciones en ejecución. Si falta un campo o viene mal, se ignora o se usa un valor por defecto (antes se asumía la forma).
- **`services/directory.types.ts`:** los tipos salen del adapter (regla 5). Quien los importaba de `Services/Directory.adapter` ahora los toma de aquí.
- **Sin duplicar:** `addOperator`, `addLeader` y `addProvider` son alias de `createOperator`, `createLeader` y `createProvider` de `shared/domain/tours` (mismas RPC, mismas firmas).
- **Dos casts que quedan (`providerId as string`)** en `fetchOperatorAttachmentRules` y `fetchOperatorRates`: el tipo generado de `p_provider_id` es `string` (obligatorio) pero la función acepta `null` = "Sin proveedor". Mismo caso que `p_color` en `setProviderColor`. **Para quitarlos:** en SQL, `p_provider_id uuid DEFAULT NULL` en ambas funciones, regenerar tipos y usar `providerId ?? undefined`. Comprobado: con el tipo `p_provider_id?: string` compila.
- **`DirectoryView`:** usa `useAuth().isAdmin` y `loading` (de `features/auth`) en vez de `fetchIsAdmin`. Colores con `fetchProviderColors` de `shared/domain/tours`.
- **`rates/`:** `DirectoryRates` partido en `index.tsx` (vista), `useOperatorRates.ts` (estado, carga, validación y guardado), `rateRow.ts` (tipo `Row` y funciones puras), `constants.ts`, `CobroToggle`, `ProductCell`, `MoneyInput`. `canonCity` viene de `shared/domain/billing`. El `as RateProduct` del `<select>` se sustituye por una búsqueda en `PRODUCTS`.
- **`provider-edit/`:** `ProviderEditModal` partido (568 líneas) en `index.tsx`, `colorTarget.ts`, `Segmented`, `SampleCard`, `SwatchGrid`. Se importa como `./provider-edit`.
- **Archivos ya llenos que hay que mirar:** `features/auth` debe exportar `useAuth` por su `index.ts` (con `isAdmin` y `loading`); `shared/domain/billing` debe exportar `canonCity` (ya lo hace); `app` o el layout deben importar `DirectoryView` de `features/directory`.
- **Textos en español fijo** (pendientes de i18n): todos los del directorio (incluidos los mensajes de error del adapter).
- **Pendiente:** el `fetchRateCities` usa la fecha fija `2026-11-01` (igual que el original).

## Notas de la raíz (app, main, index.css)

- **`app/providers.tsx`:** `AppProviders` envuelve a `AuthProvider` (de `features/auth`). `App.tsx` pasa a usarlo (3 líneas).
- **`main.tsx`:** importa `./i18n` de forma explícita (antes se inicializaba como efecto de `LoginPage`, y las páginas públicas `/privacy`, `/cookies` y `/terms` dependían de eso). Quita `import "i18next"` (la ampliación de tipos está en `i18n/i18n.d.ts`) y el `(window as any).supabase`: ahora `Window.supabase` está tipado (solo en desarrollo).
- **`index.css`:** copia exacta del original.
- **`types/cally.d.ts`:** borrar. Comprobado: ningún archivo usa esos elementos.
- **Directorio, casts pendientes:** `database.types.ts` sigue con `p_provider_id: string` y `p_color: string` obligatorios. En SQL: `p_provider_id uuid DEFAULT NULL` (reglas y tarifas) y `p_color text DEFAULT NULL` (`admin_set_provider_color`); regenerar tipos; después se quitan los 3 `as string`.

## Plan de pruebas final (original vs refactorizado)

Se preparan **al final**, con la refactorización corriendo y **antes de comprimir** el proyecto. Cada prueba se hace dos veces, una con el proyecto original y otra con `src-01`, y se comparan. Van de más suave a más profunda: cada nivel solo se hace si el anterior pasa.

### Prueba 1: Arranque y rendimiento (superficial)

Objetivo: comprobar que nada se ha roto al compilar y que el refactor no empeora la carga. No se espera mucha diferencia.

- `npm run dev` arranca sin errores en consola; `npm run build` termina sin errores ni avisos nuevos (el build puede fallar en silencio donde el dev no).
- `tsc --noEmit` limpio. Aquí caen los imports que apuntan a archivos aún vacíos (ver "Contrato que `support`, `consultor`, `events` y `guides` esperan de `shared/`"), los exports que faltan en los `index.ts` (`calendars`, `metrics`, `availability`, `shared/domain/tours`) y los cambios de BD sin probar (`support.adapter.ts`, `assistant.adapter.ts`, `billing.adapter.ts`, `tour_briefings`, columnas de `guides`).
- Tamaño del bundle (`dist/`) y de los chunks, original frente a refactorizado.
- Tiempo de carga inicial y de cambio de vista (día, semana, mes) con el mismo número de tours.
- Peticiones a Supabase al abrir el calendario: mismas consultas, sin duplicados nuevos (`useSupabaseEvents`, realtime). Y al abrir la ficha de un tour: las mismas consultas que antes (`event-body`).
- Consola sin warnings de React (claves, `act`, etc.).

### Prueba 2: Estructura y limpieza (media)

Objetivo: que el código cumpla las reglas de este mapa. Se mide con herramientas, no a mano.

- **Regla 3:** ninguna ruta pasa de 3 niveles bajo `features/`.
- **Regla 4:** nadie importa de las entrañas de otra sección, solo de su `index.ts`.
- **Regla 5:** ningún archivo pasa de 300 líneas (objetivo) ni de 500 (máximo).
- **Regla 6:** ninguna llamada a `supabase` ni `fetch` fuera de `*.adapter.ts` (`ProfileMenu` y `features/auth` son excepciones conocidas hasta tener su `profile.adapter.ts`).
- **Regla 7:** `shared` no importa de `features`; sin ciclos entre secciones (ojo con `guides` ↔ `calendars`).
- **Regla 8:** cero `as unknown as`, `as any` y `eslint-disable` de `any` (salvo los dos `as unknown as` sobre selects con joins que el mapa admite).
- Código muerto: la tabla "Candidatos a borrar" y el "Código muerto, no migrado" de `shared/domain/tours` confirmados con `knip` y borrados.
- Duplicados resueltos: `providerColor.ts` de `consultor`, `day/ActionToast.tsx` frente a `shared/ui/ActionToast`, `getWeekDates`, `norm`/`normalizeText` frente a `shared/utils/text.ts`, `useIsDesktop` frente a `shared/hooks/useIsMobile.ts`, `LanguageChip` frente a `shared/ui/LanguageFlag`, teléfonos frente a `shared/utils/phone.ts`.
- i18n: es/en/nl con las mismas claves en los 14 namespaces (si falta una, i18next cae a español sin avisar).
- Secretos: ninguna clave en el código ni en el historial; revisar `VITE_GEMINI_API_KEY` (la foto de `tourPhoto.adapter.ts` sigue yendo por el navegador) y `SUPPORT_EMAIL` en `features/auth`.

### Prueba 3: Respuestas y comportamiento (profunda)

Objetivo: que el refactor responde igual que el original con los mismos datos. Se hace con la misma BD y los mismos usuarios, como admin y como guía, y se compara pantalla a pantalla.

- **Datos:** mismos importes en `billing` con el mismo mes (admin y guía); mismo Excel exportado (cabeceras y orden por franja, `FULLDAY` incluido); mismo resultado al guardar alcance o tarifa manual (la RPC ahora envía `undefined` donde antes iba `null`).
- **Calendario:** filtros de ciudad, proveedor y operador; cambio día/semana/mes; arrastrar para reordenar la semana como admin y que el orden se guarde; confirmar y rechazar un tour como guía; llegada desde una notificación con tour; panel lateral de guías.
- **Hoja del mes:** editar celda (Enter, Tab, Esc, escribir encima); selector de guía; Mayús para rangos; Duplicar, Editar y Borrar; cancelar un tour pide confirmación; ocultar columnas (se recuerda al recargar); barra de scroll inferior; al abrir un mes baja a hoy; solo lectura sin ser admin.
- **Ficha del tour:** editar y guardar (Brujas y Bruselas), radios, briefing, asignar/quitar/confirmar/rechazar guía, invitación por email, finalizar y revisión de fotos, comentario interno como admin y como guía.
- **Guías:** lista por categorías (buscar, arrastrar, orden guardado), perfil del guía (editar datos, rol, radios, días fijos, notas), calendario de disponibilidad y notas, abrir un tour desde una tarjeta.
- **Billing:** modal "Añadir cobro", voucher de guía y de admin (generar, historial, borrar, añadir a tour).
- **Adjuntos y fotos:** subir un adjunto a un tour desde `billing` y desde `calendars` (`uploadTourAttachment` compartido); importar tours desde foto y desde WhatsApp; prefijos de teléfono (`++32`, `0032` → `+32`).
- **Asistentes:** Mila (admin) responde, hace una consulta `<lookup>`, propone una asignación y la confirma; Nora (guía) abre un ticket con foto y lo ve en "Mis tickets"; el admin lo responde en `AdminTickets`.
- **Sesión y roles:** login, recuperar contraseña, cambio de tema (claro/oscuro/sistema), cambio de idioma, `ProtectedRoute`, una guía no ve nada de admin.
- **Tiempo real:** un cambio hecho en otra pestaña aparece sin recargar.
- **Criterio:** cualquier diferencia de datos o de comportamiento con el original es un fallo del refactor hasta demostrar lo contrario.

## Herramientas (paso final, después de las pruebas)

Se preparan cuando el refactor corra bien: `knip` (exports, archivos y dependencias sin uso), `madge` (ciclos y grafo/diagrama de dependencias), `dependency-cruiser` (reglas 4 y 7 automáticas), `gitleaks` o `trufflehog` (claves y secretos), y un visor de bundle (`vite-bundle-visualizer`) para la prueba 1. Más un diagrama visual de la estructura final.
