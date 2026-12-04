import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Header from "./components/Header.jsx";
import StoresList from "./pages/StoresList.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Config from "./pages/Config.jsx";
import VisionDemo from "./pages/VisionDemo.jsx";

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("wt-theme") || "light");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("wt-theme", theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "light" ? "dark" : "light"));

  return (
    <>
      <Header theme={theme} onToggleTheme={toggle} />
      <Routes>
        <Route path="/" element={<Navigate to="/stores" replace />} />
        <Route path="/config" element={<Navigate to="/stores" replace />} />
        <Route path="/stores" element={<StoresList />} />
        <Route path="/stores/:storeId" element={<Dashboard />} />
        <Route path="/stores/:storeId/config" element={<Config mode="store" />} />
        <Route path="/stores/:storeId/vision-demo" element={<VisionDemo />} />
        <Route path="/standards" element={<Config mode="standard" />} />
        <Route path="*" element={<Navigate to="/stores" replace />} />
      </Routes>
    </>
  );
}
