import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../login/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import VoucherModal, { type VoucherView } from "./VoucherModal";
import VoucherHistory from "./VoucherHistory";
import { Plus, X } from "lucide-react";

const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";

interface VoucherFormData {
  empresa: string;
  nif: string;
  direccion: string;
  cpCiudad: string;
  guiaTour: string;
  concepto: string;
  importe: string;
  pax: string;
  guiaEncargado: string;
}

interface DatosEmpresa {
  nif: string;
  direccion: string;
  cpCiudad: string;
  concepto: string;
  guiaEncargado: string;
}

const CAMPOS_VACIOS: VoucherFormData = {
  empresa: "",
  nif: "",
  direccion: "",
  cpCiudad: "",
  guiaTour: "",
  concepto: "",
  importe: "",
  pax: "",
  guiaEncargado: "",
};

const OPCION_NUEVA = "__nueva__";

type Tab = "voucher" | "history";

async function getAuthHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Voucher() {
  const { t } = useTranslation("billing");
  const { profile } = useAuth();

  const [tab, setTab] = useState<Tab>("voucher");

  const [form, setForm] = useState<VoucherFormData>(CAMPOS_VACIOS);
  const [generando, setGenerando] = useState(false);
  const [resultado, setResultado] = useState<VoucherView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [empresasConocidas, setEmpresasConocidas] = useState<
    Record<string, DatosEmpresa>
  >({});
  const [guiasConocidas, setGuiasConocidas] = useState<string[]>([]);

  const [empresaModoNuevo, setEmpresaModoNuevo] = useState(false);
  const [guiaTourModoNuevo, setGuiaTourModoNuevo] = useState(false);

  const [radiosOn, setRadiosOn] = useState(false);
  const [radiosCantidad, setRadiosCantidad] = useState("");
  const [radiosPrecio, setRadiosPrecio] = useState("2.5");

  // "2,5" y "2.5" valen igual
  const precioNum = Number(radiosPrecio.replace(",", "."));
  const cantidadNum = Number(radiosCantidad);
  const radiosValidos =
    !radiosOn ||
    (Number.isInteger(cantidadNum) && cantidadNum > 0 && precioNum > 0);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("vouchers")
        .select(
          "empresa, nif, direccion, cp_ciudad, guia_tour, concepto, guia_encargado, created_at",
        )
        .order("created_at", { ascending: false });

      if (error || !data) return;

      const empresas: Record<string, DatosEmpresa> = {};
      const guias = new Set<string>();

      for (const fila of data) {
        if (!empresas[fila.empresa]) {
          empresas[fila.empresa] = {
            nif: fila.nif,
            direccion: fila.direccion,
            cpCiudad: fila.cp_ciudad,
            concepto: fila.concepto,
            guiaEncargado: fila.guia_encargado,
          };
        }

        if (fila.guia_tour?.trim()) {
          guias.add(fila.guia_tour.trim());
        }
      }

      setEmpresasConocidas(empresas);
      setGuiasConocidas(Array.from(guias).sort());
      setEmpresaModoNuevo(Object.keys(empresas).length === 0);
      setGuiaTourModoNuevo(guias.size === 0);
    })();
  }, []);

  const camposCompletos =
    Object.values(form).every((valor) => valor.trim() !== "") && radiosValidos;

  const handleChange = (campo: keyof VoucherFormData, valor: string) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  };

  const handleSeleccionarEmpresa = (valor: string) => {
    if (valor === OPCION_NUEVA) {
      setEmpresaModoNuevo(true);
      setForm((prev) => ({ ...prev, empresa: "" }));
      return;
    }

    const conocida = empresasConocidas[valor];

    setForm((prev) => ({
      ...prev,
      empresa: valor,
      ...(conocida
        ? {
            nif: conocida.nif,
            direccion: conocida.direccion,
            cpCiudad: conocida.cpCiudad,
            concepto: conocida.concepto,
            guiaEncargado: conocida.guiaEncargado,
          }
        : {}),
    }));
  };

  const handleSeleccionarGuiaTour = (valor: string) => {
    if (valor === OPCION_NUEVA) {
      setGuiaTourModoNuevo(true);
      setForm((prev) => ({ ...prev, guiaTour: "" }));
      return;
    }

    setForm((prev) => ({ ...prev, guiaTour: valor }));
  };

  const handleGenerar = async () => {
    if (!camposCompletos || !profile) return;
    const empresaGenerada = form.empresa;

    setError(null);
    setGenerando(true);

    try {
      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeader()),
        },
        body: JSON.stringify({
          ...form,
          importe: Number(form.importe),
          pax: Number(form.pax),
          ...(radiosOn
            ? { radios: { cantidad: cantidadNum, precio: precioNum } }
            : {}),
        }),
      });

      if (!res.ok) {
        throw new Error("No se pudo generar el voucher");
      }

      const data: { id: string; pdfUrl: string; numero: string } =
        await res.json();
      setResultado({ ...data, empresa: empresaGenerada });
      setForm(CAMPOS_VACIOS);
      setRadiosOn(false);
      setRadiosCantidad("");
      setRadiosPrecio("2.5");
      setEmpresaModoNuevo(Object.keys(empresasConocidas).length === 0);
      setGuiaTourModoNuevo(guiasConocidas.length === 0);
    } catch {
      setError(t("vouchers.messages.generationError"));
    } finally {
      setGenerando(false);
    }
  };

  // Lanza el error si falla: el modal lo captura y muestra el aviso.
  const handleBorrar = async () => {
    if (!resultado) return;
    const res = await fetch(`/api/vouchers/${resultado.id}`, {
      method: "DELETE",
      headers: await getAuthHeader(),
    });
    if (!res.ok) throw new Error("delete failed");
    setResultado(null);
  };

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          {t("vouchers.title")}
        </h1>
      </div>

      <div className="mx-auto w-full max-w-xl">
        {/* ── Pestañas ── */}
        <div
          role="tablist"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-base-200 p-1"
        >
          {(
            [
              ["voucher", t("vouchers.tabs.voucher", "Voucher")],
              ["history", t("vouchers.tabs.history", "Historial")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                tab === key
                  ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm"
                  : "opacity-50 hover:opacity-80"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "voucher" ? (
          <>
            <div
              className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 space-y-4 shadow-sm`}
            >
              <ComboBox
                label={t("vouchers.form.companyOrRecipient")}
                valorLibre={form.empresa}
                onChangeLibre={(v) => handleChange("empresa", v)}
                modoNuevo={empresaModoNuevo}
                onVolverALista={() => setEmpresaModoNuevo(false)}
                opciones={Object.keys(empresasConocidas)}
                onSeleccionar={handleSeleccionarEmpresa}
              />

              <Campo
                label={t("vouchers.form.nif")}
                value={form.nif}
                onChange={(v) => handleChange("nif", v)}
              />

              <Campo
                label={t("vouchers.form.address")}
                value={form.direccion}
                onChange={(v) => handleChange("direccion", v)}
              />

              <Campo
                label={t("vouchers.form.postalCodeCity")}
                value={form.cpCiudad}
                onChange={(v) => handleChange("cpCiudad", v)}
              />

              <ComboBox
                label={t("vouchers.form.tourGuide")}
                valorLibre={form.guiaTour}
                onChangeLibre={(v) => handleChange("guiaTour", v)}
                modoNuevo={guiaTourModoNuevo}
                onVolverALista={() => setGuiaTourModoNuevo(false)}
                opciones={guiasConocidas}
                onSeleccionar={handleSeleccionarGuiaTour}
              />

              <Campo
                label={t("vouchers.form.concept")}
                value={form.concepto}
                onChange={(v) => handleChange("concepto", v)}
                placeholder={t("vouchers.form.exampleConcept")}
              />

              <div className="grid grid-cols-2 gap-4">
                <Campo
                  label={t("vouchers.form.amount")}
                  value={form.importe}
                  onChange={(v) => handleChange("importe", v)}
                  type="number"
                />

                <Campo
                  label={t("vouchers.form.pax")}
                  value={form.pax}
                  onChange={(v) => handleChange("pax", v)}
                  type="number"
                />
              </div>

              {!radiosOn ? (
                <button
                  type="button"
                  onClick={() => setRadiosOn(true)}
                  className="btn btn-sm btn-ghost gap-1.5 self-start"
                >
                  <Plus size={14} />
                  Agregar radios
                </button>
              ) : (
                <div className="grid grid-cols-[1fr_1fr_2rem] gap-2 items-end">
                  <Campo
                    label="Cantidad de radios"
                    value={radiosCantidad}
                    onChange={setRadiosCantidad}
                    type="number"
                  />
                  <Campo
                    label="Precio por unidad"
                    value={radiosPrecio}
                    onChange={setRadiosPrecio}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setRadiosOn(false);
                      setRadiosCantidad("");
                      setRadiosPrecio("2.5");
                    }}
                    className="btn btn-ghost btn-sm btn-square mb-1"
                    aria-label="Quitar radios"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <Campo
                label={t("vouchers.form.guideInCharge")}
                value={form.guiaEncargado}
                onChange={(v) => handleChange("guiaEncargado", v)}
              />
            </div>

            {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

            <button
              onClick={handleGenerar}
              disabled={!camposCompletos || generando}
              className="btn mt-6 w-full bg-base-content text-base-100 hover:bg-base-content/85 border-none font-semibold disabled:opacity-30"
            >
              {generando ? (
                <>
                  <span className="loading loading-spinner loading-sm" />
                  {t("vouchers.actions.generating")}
                </>
              ) : (
                t("vouchers.actions.generate")
              )}
            </button>
          </>
        ) : (
          <VoucherHistory refreshKey={resultado?.id} />
        )}

        {resultado && (
          <VoucherModal
            voucher={resultado}
            mode="new"
            onClose={() => setResultado(null)}
            onDelete={handleBorrar}
          />
        )}
      </div>
    </div>
  );
}

function Campo({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (valor: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
        {label}
      </span>

      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`input input-bordered w-full ${SURFACE}`}
      />
    </label>
  );
}

function ComboBox({
  label,
  valorLibre,
  onChangeLibre,
  modoNuevo,
  onVolverALista,
  opciones,
  onSeleccionar,
}: {
  label: string;
  valorLibre: string;
  onChangeLibre: (valor: string) => void;
  modoNuevo: boolean;
  onVolverALista: () => void;
  opciones: string[];
  onSeleccionar: (valor: string) => void;
}) {
  const { t } = useTranslation("billing");

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
        {label}
      </span>

      {modoNuevo ? (
        <div className="flex flex-col gap-1">
          <input
            type="text"
            value={valorLibre}
            onChange={(e) => onChangeLibre(e.target.value)}
            className={`input input-bordered w-full ${SURFACE}`}
            autoFocus
          />

          {opciones.length > 0 && (
            <button
              type="button"
              onClick={onVolverALista}
              className="self-start text-xs opacity-50 hover:opacity-90 underline"
            >
              {t("vouchers.actions.chooseFromList")}
            </button>
          )}
        </div>
      ) : (
        <select
          value={valorLibre || ""}
          onChange={(e) => onSeleccionar(e.target.value)}
          className={`select select-bordered w-full ${SURFACE}`}
        >
          <option value="" disabled>
            {t("vouchers.actions.selectOption")}
          </option>

          {opciones.map((op) => (
            <option key={op} value={op}>
              {op}
            </option>
          ))}

          <option value={OPCION_NUEVA}>+ {t("vouchers.actions.addNew")}</option>
        </select>
      )}
    </label>
  );
}
