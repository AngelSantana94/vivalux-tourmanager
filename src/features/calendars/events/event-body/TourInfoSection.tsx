import {
  Building2,
  CalendarClock,
  CalendarDays,
  Clock,
  Compass,
  Landmark,
  Languages,
  Lock,
  MapPin,
  StickyNote,
  Tag,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  isVisolumeProvider,
  VISOLUME_LANGUAGE,
  type CalendarEvent,
  type GuideRef,
} from "../../../../shared/domain/tours";
import LanguageFlag, {
  LANGUAGE_OPTIONS,
} from "../../../../shared/ui/LanguageFlag";
import type { RadioDraft, TourFormState } from "../types";
import AreaField from "./AreaField";
import BriefingRow from "./BriefingRow";
import { BRUSELAS_FIELDS, SECTION_CARD } from "./constants";
import { isBruselasTour } from "./helpers";
import InfoRow from "./InfoRow";
import LeaderRow from "./LeaderRow";
import NotesRow from "./NotesRow";
import RadiosRow from "./RadiosRow";
import type { NamedRef, SetForm, TourMetaOf } from "./types";

const INPUT = "input input-bordered input-sm flex-1 min-h-10 rounded-xl bg-base-100";
const SELECT =
  "select select-bordered select-sm flex-1 min-h-10 rounded-xl bg-base-100";

// Columna izquierda: datos del tour (lectura para todos; edición solo admin).
export default function TourInfoSection({
  event,
  meta,
  form,
  setForm,
  canEdit,
  isAdmin,
  language,
  providers,
  operators,
  tourLeaders,
  leaderOperators,
  guides,
  radioStock,
  radios,
  onRadiosChange,
}: {
  event: CalendarEvent;
  meta: TourMetaOf;
  form: TourFormState;
  setForm: SetForm;
  canEdit: boolean;
  isAdmin: boolean;
  language: { value: string | null; locked: boolean };
  providers: NamedRef[];
  operators: NamedRef[];
  tourLeaders: (NamedRef & { phone: string | null })[];
  leaderOperators: Map<string, Set<string>>;
  guides: GuideRef[];
  radioStock: Record<string, number>;
  radios: RadioDraft[];
  onRadiosChange: (next: RadioDraft[]) => void;
}) {
  const { t } = useTranslation("eventBody");

  const isBruselas = isBruselasTour(meta);
  const meetingLabel = isBruselas
    ? "Hora y Punto de Encuentro"
    : t("tourInfo.meetingPoint");
  const courierLabel = isBruselas
    ? "Guía Acompañante o Cliente"
    : t("tourInfo.courier");

  // Ciudad: lectura desde el evento; en edición, desde el formulario.
  const cityValue = form.city ?? meta.city ?? null;
  const dateValue = form.date?.slice(0, 10) ?? event.date.slice(0, 10);

  return (
    <section className={SECTION_CARD}>
      <div className="px-3 sm:px-5 pt-4 pb-2">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] opacity-45">
          {t("tourInfo.title")}
        </h2>
      </div>

      <div className="flex flex-col">
        {/* Fecha: solo la coordinadora, mientras edita. Cambiarla mueve el tour
            de día; los guías asignados se conservan. */}
        {canEdit && (
          <InfoRow
            icon={<CalendarDays size={16} />}
            iconBg="bg-rose-100"
            iconColor="text-rose-600"
            label={t("tourInfo.date", { defaultValue: "Fecha" })}
            value={dateValue}
            editing
            editField={
              <input
                type="date"
                value={dateValue}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) setForm((f) => ({ ...f, date: v }));
                }}
                className="input input-bordered input-sm flex-1 min-w-0 max-w-[12rem] min-h-10 rounded-xl bg-base-100"
              />
            }
          />
        )}

        <InfoRow
          icon={<Compass size={16} />}
          iconBg="bg-blue-100"
          iconColor="text-blue-600"
          label={t("tourInfo.provider")}
          value={meta.providerName ?? null}
          editing={canEdit}
          editField={
            <select
              value={form.provider_id ?? ""}
              onChange={(e) => {
                const id = e.target.value || null;
                const name = providers.find((p) => p.id === id)?.name;
                setForm((f) => ({
                  ...f,
                  provider_id: id,
                  // Al elegir Visolume el idioma pasa a Español.
                  ...(isVisolumeProvider(name)
                    ? { language: VISOLUME_LANGUAGE }
                    : {}),
                }));
              }}
              className={SELECT}
            >
              <option value="">{t("unassigned")}</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          }
        />

        <InfoRow
          icon={<Building2 size={16} />}
          iconBg="bg-purple-100"
          iconColor="text-purple-600"
          label={t("tourInfo.operator")}
          value={meta.operatorName ?? null}
          editing={canEdit}
          editField={
            <select
              value={form.tour_operator_id ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  tour_operator_id: e.target.value || null,
                }))
              }
              className={SELECT}
            >
              <option value="">{t("unassigned")}</option>
              {operators.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          }
        />

        <InfoRow
          icon={<Tag size={16} />}
          iconBg="bg-emerald-100"
          iconColor="text-emerald-600"
          label={t("tourInfo.tourType")}
          value={event.tour}
          editing={canEdit}
          editField={
            <input
              type="text"
              value={form.tour_type}
              onChange={(e) =>
                setForm((f) => ({ ...f, tour_type: e.target.value }))
              }
              className={INPUT}
            />
          }
        />

        {/* Ciudad: debajo del tipo de tour. */}
        <InfoRow
          icon={<Landmark size={16} />}
          iconBg="bg-amber-100"
          iconColor="text-amber-600"
          label={t("tourInfo.city", { defaultValue: "Ciudad" })}
          value={cityValue}
          editing={canEdit}
          editField={
            <input
              type="text"
              value={form.city ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              className={INPUT}
            />
          }
        />

        {/* Punto de encuentro. En Bruselas es "Hora y Punto de Encuentro" y
            suele ser un texto largo: se muestra entero (varias líneas) y se
            edita en un cuadro grande. */}
        <InfoRow
          icon={<MapPin size={16} />}
          iconBg="bg-pink-100"
          iconColor="text-pink-600"
          label={meetingLabel}
          value={form.meeting_point}
          wrap={isBruselas}
          editing={canEdit}
          editField={
            isBruselas ? (
              <AreaField
                value={form.meeting_point ?? ""}
                onChange={(v) => setForm((f) => ({ ...f, meeting_point: v }))}
                rows={5}
                placeholder={t("tourInfo.meetingPointPlaceholder")}
              />
            ) : (
              <input
                type="text"
                placeholder={t("tourInfo.meetingPointPlaceholder")}
                value={form.meeting_point}
                onChange={(e) =>
                  setForm((f) => ({ ...f, meeting_point: e.target.value }))
                }
                className={INPUT}
              />
            )
          }
        />

        <LeaderRow
          label={courierLabel}
          leaderName={meta.tourLeaderName ?? null}
          metaPhone={meta.leaderPhone}
          form={form}
          setForm={setForm}
          editing={canEdit}
          tourLeaders={tourLeaders}
          leaderOperators={leaderOperators}
        />

        {/* Hora de llegada aproximada (Agenda Brujas): SIEMPRE visible (aunque
            el Sheet no la traiga) y editable, para que la coordinadora pueda
            rellenarla sobre la marcha desde el móvil. En Bruselas no se pinta:
            "Hora y Punto de Encuentro" ya trae ambos datos. */}
        {!isBruselas && (
          <InfoRow
            icon={<CalendarClock size={16} />}
            iconBg="bg-teal-100"
            iconColor="text-teal-600"
            label={t("tourInfo.arrivalTime", { defaultValue: "Hora llegada" })}
            value={form.arrival_time || null}
            wrap
            editing={canEdit}
            editField={
              <AreaField
                value={form.arrival_time ?? ""}
                onChange={(v) => setForm((f) => ({ ...f, arrival_time: v }))}
                rows={2}
                placeholder="Ej.: 10:30 · tren de las 9:45"
              />
            }
          />
        )}

        {/* Columnas de la Agenda de Bruselas: solo en sus tours, SIEMPRE
            visibles aunque estén vacías y editables. `wrap` porque suelen ser
            itinerarios de varias líneas. */}
        {isBruselas &&
          BRUSELAS_FIELDS.map(
            ({ key, icon: Icon, iconBg, iconColor, i18n, label, rows }) => (
              <InfoRow
                key={key}
                icon={<Icon size={16} />}
                iconBg={iconBg}
                iconColor={iconColor}
                label={t(i18n, { defaultValue: label })}
                value={form[key] || null}
                wrap
                editing={canEdit}
                editField={
                  <AreaField
                    value={form[key] ?? ""}
                    onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
                    rows={rows}
                  />
                }
              />
            ),
          )}

        <NotesRow
          icon={<StickyNote size={16} />}
          iconBg="bg-orange-100"
          iconColor="text-orange-600"
          label={t("tourInfo.notes")}
          value={form.notes || t("tourInfo.noNotes")}
          hasValue={!!form.notes}
          editing={canEdit}
          editField={
            <textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder={t("tourInfo.notesPlaceholder")}
              className="textarea textarea-bordered textarea-sm flex-1 rounded-xl bg-base-100"
              rows={6}
            />
          }
        />

        <InfoRow
          icon={<Clock size={16} />}
          iconBg="bg-slate-100"
          iconColor="text-slate-500"
          label={t("tourInfo.pax")}
          value={String(form.pax ?? 0)}
          editing={canEdit}
          editField={
            <input
              type="number"
              min={0}
              value={form.pax}
              onChange={(e) =>
                setForm((f) => ({ ...f, pax: Number(e.target.value) }))
              }
              className="input input-bordered input-sm w-24"
            />
          }
        />

        <RadiosRow
          radios={radios}
          onChange={onRadiosChange}
          editing={canEdit}
          guides={guides}
          stock={radioStock}
        />

        {/* Idioma: debajo de Radios, con su bandera. */}
        <InfoRow
          icon={<Languages size={16} />}
          iconBg="bg-cyan-100"
          iconColor="text-cyan-600"
          label={t("tourInfo.language", { defaultValue: "Idioma" })}
          value={language.value}
          extra={<LanguageFlag language={language.value} />}
          editing={canEdit}
          editField={
            <div className="flex flex-1 items-center gap-2 min-w-0">
              <select
                value={language.locked ? VISOLUME_LANGUAGE : (form.language ?? "")}
                disabled={language.locked}
                onChange={(e) =>
                  setForm((f) => ({ ...f, language: e.target.value || null }))
                }
                className={`${SELECT} disabled:opacity-60`}
              >
                <option value="">{t("unassigned")}</option>
                {/* Si el Sheet trajo un idioma fuera de la lista, se conserva. */}
                {form.language && !LANGUAGE_OPTIONS.includes(form.language) && (
                  <option value={form.language}>{form.language}</option>
                )}
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              {language.locked && (
                <span className="flex items-center gap-1 text-[11px] font-semibold opacity-50 shrink-0">
                  <Lock size={11} />
                  {t("tourInfo.languageLockedVisolume", {
                    defaultValue: "Visolume: siempre Español",
                  })}
                </span>
              )}
            </div>
          }
        />

        {/* Briefing (todos los tours): archivos con las instrucciones del día.
            Los sube la coordinadora; el guía los abre o descarga. */}
        <BriefingRow tourId={event.id} isAdmin={isAdmin} />
      </div>
    </section>
  );
}
