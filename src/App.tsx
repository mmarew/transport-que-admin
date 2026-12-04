import { AppRoutes } from "./routes";
import { useAuth } from "./context/AuthContext";

function App() {
  const { isSessionReady } = useAuth();

  if (!isSessionReady) {
    return (
      <div className="app-page-loader">
        <span className="app-page-loader-spinner" />
      </div>
    );
  }

  return <AppRoutes />;
}

export default App;
