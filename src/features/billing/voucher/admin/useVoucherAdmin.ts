import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../../auth";
import {
  deleteAdminVoucher,
  fetchAdminIssuer,
  fetchAdminVoucherRows,
  generateAdminVoucher,
  type AdminVoucherResult,
  type Emisor,
} from "../../services/adminVoucher.adapter";
import { OPCION_NUEVA } from "../constants";
import type { Tab } from "../types";
import { EMISOR_VACIO, EMPRESA_VACIA } from "./constants";
import { filaAEmpresa, str } from "./helpers";
import type { CompanyForm, DatosEmpresa, Descripcion } from "./types";
import { useExpSelector } from "./useExpSelector";

// Estado del voucher de administración: EXP, empresa (TO), descripciones, local
// guides, emisor (FROM), generación y acciones sobre el PDF resultante.
export function useVoucherAdmin() {
  const { isAdmin } = useAuth();
  const { t } = useTranslation("billing");

  const [tab, setTab] = useState<Tab>("voucher");
  const [historyKey, setHistoryKey] = useState(0);

  const expSel = useExpSelector(isAdmin);

  // ── TO ──
  const [company, setCompany] = useState<CompanyForm>(EMPRESA_VACIA);

  // Empresas ya registradas: elegirlas de la lista o escribir una nueva.
  const [empresasConocidas, setEmpresasConocidas] = useState<
    Record<string, DatosEmpresa>
  >({});
  const [empresaModoNuevo, setEmpresaModoNuevo] = useState(true);

  // ── Descripciones y Local guide ──
  const [items, setItems] = useState<Descripcion[]>([
    { texto: "", importe: "" },
  ]);

  const [guides, setGuides] = useState<string[]>([""]);

  // ── FROM (se guarda por cuenta) ──
  const [emisor, setEmisor] = useState<Emisor>(EMISOR_VACIO);
  const [emisorGuardado, setEmisorGuardado] = useState(false);
  const [editandoEmisor, setEditandoEmisor] = useState(false);

  const [generando, setGenerando] = useState(false);
  const [resultado, setResultado] = useState<AdminVoucherResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);

  // Carga el FROM guardado de esta cuenta.
  useEffect(() => {
    if (!isAdmin) return;

    fetchAdminIssuer()
      .then((data) => {
        if (data) {
          setEmisor(data);
          setEmisorGuardado(true);
        }
      })
      .catch(() => {
        // Sin FROM guardado: se escribe a mano.
      });
  }, [isAdmin]);

  // Empresas registradas: la fila más reciente de cada empresa manda.
  const cargarEmpresas = useCallback(async () => {
    let data;
    try {
      data = await fetchAdminVoucherRows();
    } catch {
      return;
    }

    const empresas: Record<string, DatosEmpresa> = {};

    for (const fila of data) {
      const nombre = str(fila.empresa).trim();
      if (nombre && !empresas[nombre]) {
        empresas[nombre] = filaAEmpresa(fila);
      }
    }

    setEmpresasConocidas(empresas);
    setEmpresaModoNuevo(Object.keys(empresas).length === 0);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void cargarEmpresas();
  }, [isAdmin, cargarEmpresas]);

  const setCompanyField = <K extends keyof CompanyForm>(
    campo: K,
    valor: CompanyForm[K],
  ) => setCompany((prev) => ({ ...prev, [campo]: valor }));

  // Elegir una empresa de la lista trae sus datos; "+ Añadir nueva" pasa a
  // escribirla a mano y borra lo que se había autorrellenado.
  const handleSeleccionarEmpresa = (valor: string) => {
    if (valor === OPCION_NUEVA) {
      setEmpresaModoNuevo(true);
      setCompany(EMPRESA_VACIA);
      return;
    }

    const conocida = empresasConocidas[valor];
    setCompany((prev) =>
      conocida ? { empresa: valor, ...conocida } : { ...prev, empresa: valor },
    );
  };

  const total = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.importe) || 0), 0),
    [items],
  );

  const emisorCompleto = Object.values(emisor).every((v) => v.trim() !== "");

  const itemsCompletos = items.every(
    (it) => it.texto.trim() !== "" && Number(it.importe) > 0,
  );

  const camposCompletos =
    expSel.exp.trim() !== "" &&
    company.empresa.trim() !== "" &&
    company.direccion.trim() !== "" &&
    company.ciudad.trim() !== "" &&
    company.codigoPostal.trim() !== "" &&
    company.docNumero.trim() !== "" &&
    itemsCompletos &&
    emisorCompleto;

  const updateItem = (i: number, campo: keyof Descripcion, valor: string) =>
    setItems((prev) =>
      prev.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)),
    );

  const updateGuide = (i: number, valor: string) =>
    setGuides((prev) => prev.map((g, idx) => (idx === i ? valor : g)));
  const removeItem = (i: number) =>
    setItems((prev) => prev.filter((_, idx) => idx !== i));

  const addItem = () =>
    setItems((prev) => [...prev, { texto: "", importe: "" }]);

  const removeGuide = (i: number) =>
    setGuides((prev) => prev.filter((_, idx) => idx !== i));

  const addGuide = () => setGuides((prev) => [...prev, ""]);

  const updateEmisor = (campo: keyof Emisor, valor: string) =>
    setEmisor((p) => ({ ...p, [campo]: valor }));

  const handleGenerar = async () => {
    if (!camposCompletos) return;

    setError(null);
    setGenerando(true);

    try {
      const data = await generateAdminVoucher({
        exp: expSel.exp,
        empresa: company.empresa,
        razonSocial: company.razonSocial,
        direccion: company.direccion,
        ciudad: company.ciudad,
        codigoPostal: company.codigoPostal,
        docTipo: company.docTipo,
        docNumero: company.docNumero,
        items: items.map((it) => ({
          descripcion: it.texto,
          importe: Number(it.importe),
        })),
        localGuides: guides.map((g) => g.trim()).filter(Boolean),
        from: emisor,
      });

      setResultado(data);
      setHistoryKey((k) => k + 1);

      // Se vacía el documento; el FROM se queda (ya quedó guardado).
      expSel.reset();
      setCompany(EMPRESA_VACIA);
      setItems([{ texto: "", importe: "" }]);
      setGuides([""]);
      setEmisorGuardado(true);
      setEditandoEmisor(false);

      // La empresa recién usada pasa a estar en la lista.
      void cargarEmpresas();
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : t("vouchers.messages.generationError"),
      );
    } finally {
      setGenerando(false);
    }
  };

  // ── Descargar ──
  const handleDescargar = async () => {
    if (!resultado) return;

    try {
      const res = await fetch(resultado.pdfUrl);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = resultado.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(resultado.pdfUrl, "_blank");
    }
  };

  // ── Compartir como archivo adjunto ──
  const handleCompartir = async () => {
    if (!resultado) return;

    try {
      const res = await fetch(resultado.pdfUrl);
      const blob = await res.blob();

      const file = new File([blob], resultado.fileName, {
        type: "application/pdf",
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: t("vouchers.messages.voucherTitle"),
          text: t("vouchers.messages.voucherText"),
        });
      } else if (navigator.share) {
        await navigator.share({
          title: t("vouchers.messages.voucherTitle"),
          url: resultado.pdfUrl,
        });
      } else {
        await navigator.clipboard.writeText(resultado.pdfUrl);
        alert(t("vouchers.messages.linkCopied"));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error("Error al compartir:", err);
      }
    }
  };
  const handleBorrar = async () => {
    if (!resultado) return;

    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) {
      return;
    }

    setBorrando(true);

    try {
      await deleteAdminVoucher(resultado.id);

      setResultado(null);
      setHistoryKey((k) => k + 1);
    } catch {
      setError(t("vouchers.messages.deleteError"));
    } finally {
      setBorrando(false);
    }
  };

  const handleLimpiarVentana = () => {
    setResultado(null);
    setError(null);
  };

  // Abrir un voucher desde el historial.
  const openFromHistory = (r: AdminVoucherResult) => {
    setError(null);
    setResultado(r);
  };

  // Si el voucher borrado es el que está abierto abajo, se cierra.
  const closeIfOpen = (id: string) => {
    if (resultado?.id === id) setResultado(null);
  };

  return {
    isAdmin,
    tab,
    setTab,
    historyKey,
    expSel,
    company,
    setCompanyField,
    empresasConocidas,
    empresaModoNuevo,
    setEmpresaModoNuevo,
    handleSeleccionarEmpresa,
    items,
    total,
    updateItem,
    removeItem,
    addItem,
    guides,
    updateGuide,
    removeGuide,
    addGuide,
    emisor,
    emisorGuardado,
    editandoEmisor,
    setEditandoEmisor,
    updateEmisor,
    generando,
    resultado,
    error,
    borrando,
    camposCompletos,
    handleGenerar,
    handleDescargar,
    handleCompartir,
    handleBorrar,
    handleLimpiarVentana,
    openFromHistory,
    closeIfOpen,
  };
}
