import { AppShell } from "./components/AppShell";
import { LoginPage } from "./components/LoginPage";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";

function AppContent() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <AppShell /> : <LoginPage />;
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
