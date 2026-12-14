import { useEffect, useState } from "react";
import { useAuth } from "../features/auth";
import { CalendarView } from "../features/calendars";
import { MetricsView } from "../features/metrics";
import { GuideAvailabilityBase } from "../features/availability";
import { GuidesView } from "../features/guides";
import { BillingView, Voucher, VoucherAdmin } from "../features/billing";
import { DirectoryView } from "../features/directory";
import { AdminTickets } from "../features/support";
import {
  NavigationIntentProvider,
  NotificationsProvider,
} from "../features/notifications";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import MobileMenu from "./MobileMenu";
import Assistants from "./Assistants";
import { applyTheme } from "./useTheme";
import type { ActiveView } from "./types";

function DashboardLayout() {
  const [activeView, setActiveView] = useState<ActiveView>("calendario");
  const { isAdmin } = useAuth();

  // Tema: el guardado por la persona o, si no hay, el del sistema.
  useEffect(() => {
    applyTheme();
  }, []);

  const renderView = () => {
    switch (activeView) {
      case "metricas":
        return <MetricsView />;
      case "calendario":
        return <CalendarView />;
      case "disponibilidad":
        return <GuideAvailabilityBase />;
      case "guias":
        return <GuidesView />;
      case "facturacion":
        return <BillingView />;
      case "voucher":
        return <Voucher />;
      case "voucheradmin":
        return <VoucherAdmin />;
      case "directorio":
        return <DirectoryView />;
      case "tickets":
        // Solo coordinación. La RLS ya protege los datos; esto evita
        // además que una guía vea la pantalla vacía o con errores.
        return isAdmin ? <AdminTickets /> : <CalendarView />;
      default:
        return (
          <div className="flex flex-col items-center justify-center h-64 gap-2 opacity-20">
            <span className="text-4xl">🚧</span>
            <span className="text-sm font-medium capitalize">
              {activeView} — próximamente
            </span>
          </div>
        );
    }
  };

  return (
    // NavigationIntentProvider: permite que una notificación cambie de vista y
    // le pase a esa vista qué tour / guía abrir.
    // NotificationsProvider: una sola carga + suscripción en tiempo real para
    // la campana, el menú móvil y la vista de notificaciones.
    <NavigationIntentProvider onChangeView={setActiveView}>
      <NotificationsProvider>
        <div className="min-h-screen bg-base-100 text-base-content">
          <div className="drawer lg:drawer-open">
            <input id="my-drawer-4" type="checkbox" className="drawer-toggle" />
            <div className="drawer-content flex flex-col min-h-screen bg-base-100">
              <Navbar />
              {/* Sin padding ni margin: cada sección ocupa todo el main y pone
                  su propio espacio. Así nunca asoma una franja del color de
                  main alrededor. `pb-20` solo en móvil, para que la barra
                  inferior no tape el final del contenido. */}
              <main className="flex-1 p-0 pb-20 lg:pb-0 overflow-auto bg-base-100 [html[data-theme='light']_&]:bg-white">
                {renderView()}
              </main>
            </div>
            <Sidebar activeView={activeView} onNavigate={setActiveView} />
          </div>
          {/* MobileMenu se deja tal cual, a propósito: "directorio" no entra
              ahí todavía (no cabe / no hace falta en móvil por ahora). */}
          <div className="lg:hidden">
            <MobileMenu activeView={activeView} onNavigate={setActiveView} />
          </div>
          <Assistants />
        </div>
      </NotificationsProvider>
    </NavigationIntentProvider>
  );
}

export default DashboardLayout;