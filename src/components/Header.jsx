import { useEffect, useState } from "react";
import { NavLink, useMatch } from "react-router-dom";
import ThemeToggle from "./ThemeToggle.jsx";
import { Pill } from "./Icons.jsx";
import { getStores } from "../api/api.js";

export default function Header({ theme, onToggleTheme }) {
  const match = useMatch("/stores/:storeId/*");
  const storeId = match?.params.storeId;
  const [storeName, setStoreName] = useState(null);

  useEffect(() => {
    setStoreName(null);
    if (!storeId) return;
    let active = true;
    getStores()
      .then((list) => active && setStoreName(list.find((s) => s.storeId === storeId)?.name ?? storeId))
      .catch(() => active && setStoreName(storeId));
    return () => {
      active = false;
    };
  }, [storeId]);

  return (
    <header className={`header${storeId ? " in-store" : ""}`}>
      <div className="brand">
        <span className="logo"><Pill /></span>
        <span>Pharmacy Pickup</span>
        {storeId && <span className="store-name">{storeName ?? storeId}</span>}
      </div>
      <div className="header-right">
        <nav className="nav">
          <NavLink to="/stores" end>Stores</NavLink>
          <NavLink to="/standards">
            <span className="long">Standard values</span>
            <span className="short">Standards</span>
          </NavLink>
          {storeId && (
            <>
              <NavLink to={`/stores/${storeId}`} end>Dashboard</NavLink>
              <NavLink to={`/stores/${storeId}/config`}>
                <span className="long">Configuration</span>
                <span className="short">Config</span>
              </NavLink>
              <NavLink to={`/stores/${storeId}/vision-demo`}>
                <span className="long">Vision demo</span>
                <span className="short">Demo</span>
              </NavLink>
            </>
          )}
        </nav>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
