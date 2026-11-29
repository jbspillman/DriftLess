import { AppShell } from "./components/AppShell";
import { LoginPage } from "./components/LoginPage";
import { AuthProvider, useAuth } from "./context/AuthContext";

function AppContent() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <AppShell /> : <LoginPage />;
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
