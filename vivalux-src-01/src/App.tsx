import { AuthProvider } from "./login/AuthContext";
import ProtectedRoute from "./login/ProtectedRoute";
import DashboardLayout from "./layout/DashboardLayout";
import PrivacyPolicy from "./login/PrivacyPolicy";
import CookiesPolicy from "./login/CookiesPolicy";
import TermsOfService from "./login/TermOfService";

function App() {
  const path = window.location.pathname;

  // Páginas públicas: se muestran sin iniciar sesión
  if (path === "/privacy") return <PrivacyPolicy />;
  if (path === "/cookies") return <CookiesPolicy />;
  if (path === "/terms") return <TermsOfService />;

  return (
    <AuthProvider>
      <ProtectedRoute>
        <DashboardLayout />
      </ProtectedRoute>
    </AuthProvider>
  );
}

export default App;