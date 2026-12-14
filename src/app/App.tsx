import {
  ProtectedRoute,
  PrivacyPolicy,
  CookiesPolicy,
  TermsOfService,
} from "../features/auth";
import DashboardLayout from "../layout/DashboardLayout";
import AppProviders from "./providers";

function App() {
  const path = window.location.pathname;

  // Páginas públicas: se muestran sin iniciar sesión
  if (path === "/privacy") return <PrivacyPolicy />;
  if (path === "/cookies") return <CookiesPolicy />;
  if (path === "/terms") return <TermsOfService />;

  return (
    <AppProviders>
      <ProtectedRoute>
        <DashboardLayout />
      </ProtectedRoute>
    </AppProviders>
  );
}

export default App;
