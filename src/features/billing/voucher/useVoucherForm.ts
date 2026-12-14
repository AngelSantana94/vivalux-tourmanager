import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth";
import {
  deleteVoucher,
  fetchVoucherSuggestions,
  generateVoucher,
} from "../services/voucher.adapter";
import { CAMPOS_VACIOS, OPCION_NUEVA } from "./constants";
import type { DatosEmpresa, Tab, VoucherFormData, VoucherView } from "./types";

// Estado del formulario "Generar voucher": campos, sugerencias de vouchers
// anteriores, radios opcionales, generación y borrado.
export function useVoucherForm() {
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
    fetchVoucherSuggestions()
      .then((data) => {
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
      })
      .catch(() => {
        // Sin sugerencias: el formulario se rellena a mano.
      });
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
      const data = await generateVoucher({
        ...form,
        importe: Number(form.importe),
        pax: Number(form.pax),
        ...(radiosOn
          ? { radios: { cantidad: cantidadNum, precio: precioNum } }
          : {}),
      });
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
    await deleteVoucher(resultado.id);
    setResultado(null);
  };

  return {
    tab,
    setTab,
    form,
    generando,
    resultado,
    setResultado,
    error,
    empresasConocidas,
    guiasConocidas,
    empresaModoNuevo,
    setEmpresaModoNuevo,
    guiaTourModoNuevo,
    setGuiaTourModoNuevo,
    radiosOn,
    setRadiosOn,
    radiosCantidad,
    setRadiosCantidad,
    radiosPrecio,
    setRadiosPrecio,
    camposCompletos,
    handleChange,
    handleSeleccionarEmpresa,
    handleSeleccionarGuiaTour,
    handleGenerar,
    handleBorrar,
  };
}
