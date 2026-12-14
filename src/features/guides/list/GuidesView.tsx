import { useEffect, useMemo, useState } from "react";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import { Search } from "lucide-react";
import { useAuth } from "../../auth";
import { useNavigationIntent } from "../../notifications";
import GuideDetailView from "../detail";
import type { Guide } from "../types";
import DraggableGuide from "./DraggableGuide";
import GuideButton from "./GuideButton";
import { filterByName, normalizeText } from "./guideOrder";
import GuideTierColumn from "./GuideTierColumn";
import { TIERS } from "./GuideTiers";
import GuidesToolbar from "./GuidesToolbar";
import { useGuideReorder } from "./useGuideReorder";
import { useGuidesData } from "./useGuidesData";
import { useMyGuideId } from "./useMyGuideId";

interface GuidesViewProps {
  onSelectGuide?: (id: string) => void;
}

const centered = "flex items-center justify-center h-64";

export default function GuidesView({ onSelectGuide }: GuidesViewProps) {
  const { user, isAdmin } = useAuth();

  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);
  // Texto del buscador de guías (solo admin).
  const [search, setSearch] = useState("");

  const my = useMyGuideId(user?.id, isAdmin);
  const data = useGuidesData(isAdmin);
  const reorder = useGuideReorder({
    guides: data.guides,
    setGuides: data.setGuides,
    byTier: data.byTier,
  });

  const { target, clear } = useNavigationIntent();

  // Si llega una notificación de disponibilidad, abre el perfil de ese guía.
  useEffect(() => {
    if (!isAdmin || target?.view !== "guias") return;
    if (target.guideId) setSelectedGuideId(target.guideId);
    clear();
  }, [isAdmin, target, clear]);

  // Mientras se busca, las columnas sin coincidencias se ocultan. El arrastre
  // sigue usando `byTier` (la lista completa): mover un guía filtrado no
  // altera el orden de los que no se ven.
  const query = normalizeText(search);
  const isSearching = query.length > 0;

  const visibleByTier = useMemo(
    () => (isSearching ? filterByName(data.byTier, query) : data.byTier),
    [data.byTier, query, isSearching],
  );

  const matchCount = TIERS.reduce(
    (total, tier) => total + visibleByTier[tier.id].length,
    0,
  );

  const handleSelectGuide = (id: string) => {
    if (reorder.wasJustDragged()) return;
    setSelectedGuideId(id);
    onSelectGuide?.(id);
  };

  const cardProps = (guide: Guide) => ({
    id: guide.id,
    name: guide.name,
    email: guide.email,
    avatarUrl: guide.user_id ? data.avatars[guide.user_id] : null,
    hasAccount: guide.user_id !== null,
    isAdmin: guide.user_id ? (data.admins[guide.user_id] ?? false) : false,
    radioQuantity: guide.radio_quantity ?? 0,
  });

  // ── GUÍA: directo a su detalle, sin categorías ni arrastre ──────────────
  if (!isAdmin) {
    if (my.myGuideLoading) {
      return (
        <div className={`${centered} gap-3 opacity-30`}>
          <span className="loading loading-spinner loading-sm" />
          <span className="text-sm">Cargando tu perfil...</span>
        </div>
      );
    }

    if (my.myGuideError) {
      return (
        <div className={`${centered} px-4`}>
          <div className="text-sm text-error text-center">{my.myGuideError}</div>
        </div>
      );
    }

    if (!my.myGuideId) {
      return (
        <div className={`${centered} px-4`}>
          <div className="text-sm text-error text-center">
            No se encontró tu perfil de guía.
          </div>
        </div>
      );
    }

    // Un guía no vuelve a GuidesView: mostraría las categorías internas.
    return <GuideDetailView guideId={my.myGuideId} onBack={() => {}} />;
  }

  // ── ADMIN: detalle ──────────────────────────────────────────────────────
  if (selectedGuideId) {
    return (
      <GuideDetailView
        guideId={selectedGuideId}
        onBack={() => {
          setSelectedGuideId(null);
          void data.loadGuides(false);
        }}
      />
    );
  }

  if (data.loading) {
    return (
      <div className={`${centered} gap-3 opacity-30`}>
        <span className="loading loading-spinner loading-sm" />
        <span className="text-sm">Cargando guías...</span>
      </div>
    );
  }

  if (data.error) {
    return (
      <div className={centered}>
        <div className="text-sm text-error">{data.error}</div>
      </div>
    );
  }

  // ── ADMIN: lista por categorías ─────────────────────────────────────────
  return (
    <div className="flex flex-col gap-6 p-0 lg:p-4">
      <GuidesToolbar search={search} onSearchChange={setSearch} />

      {data.guides.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 gap-2 opacity-20">
          <span className="text-4xl">👤</span>
          <span className="text-sm">Sin guías registradas</span>
        </div>
      ) : (
        <DndContext
          sensors={reorder.sensors}
          collisionDetection={reorder.collisionDetection}
          onDragStart={reorder.handleDragStart}
          onDragEnd={reorder.handleDragEnd}
          onDragCancel={reorder.handleDragCancel}
        >
          {isSearching && matchCount === 0 && (
            <div className="flex flex-col items-center justify-center h-40 gap-2 px-4 text-center opacity-40">
              <Search size={28} />
              <span className="text-sm">
                Ningún guía coincide con «{search.trim()}»
              </span>
            </div>
          )}

          <div className="flex flex-col gap-4">
            {TIERS.filter(
              (tier) => !isSearching || visibleByTier[tier.id].length > 0,
            ).map((tier) => (
              <GuideTierColumn
                key={tier.id}
                tier={tier}
                count={visibleByTier[tier.id].length}
              >
                {visibleByTier[tier.id].map((guide) => (
                  <DraggableGuide key={guide.id} id={guide.id}>
                    <GuideButton {...cardProps(guide)} onClick={handleSelectGuide} />
                  </DraggableGuide>
                ))}
              </GuideTierColumn>
            ))}
          </div>

          {/* Copia flotante de la tarjeta mientras se arrastra */}
          <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
            {reorder.activeGuide ? (
              <div className="cursor-grabbing rotate-1 scale-[1.03] rounded-2xl shadow-xl">
                <GuideButton {...cardProps(reorder.activeGuide)} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Aviso si falla el guardado */}
      {reorder.moveError && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
          <div className="alert alert-error text-sm shadow-lg">
            <span>{reorder.moveError}</span>
          </div>
        </div>
      )}
    </div>
  );
}
