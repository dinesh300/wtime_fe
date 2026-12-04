import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getStores } from "../api/api.js";
import Card from "../components/Card.jsx";

export default function StoresList() {
  const [stores, setStores] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    getStores().then(setStores).catch((e) => setError(e.message));
  }, []);

  const q = query.trim().toLowerCase();
  const rows = (stores ?? []).filter((s) => [s.name, s.storeId, s.city].some((v) => v.toLowerCase().includes(q)));

  return (
    <main className="cfg">
      <Card title="Stores">
        <div className="inbox search">
          <input type="search" placeholder="Search by name, ID or city" aria-label="Search stores" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {error && <p className="error">{error}</p>}
        {!stores && !error && <p className="hint">Loading…</p>}
        {stores && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Store ID</th><th>Name</th><th>City</th>
                  <th className="num">Check-in windows</th><th className="num">Current wait</th>
                  <th>Status</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.storeId}>
                    <td className="mono">{s.storeId}</td>
                    <td><b>{s.name}</b></td>
                    <td>{s.city}</td>
                    <td className="num mono">{s.windowsOpen}</td>
                    <td className="num mono">{s.waitMinutes} min</td>
                    <td>
                      <span className={`badge ${s.status === "OK" ? "ok" : "warn"}`}>
                        {s.status === "OK" ? "OK" : "After closing"}
                      </span>
                    </td>
                    <td className="row-links">
                      <Link to={`/stores/${s.storeId}`}>Dashboard</Link>
                      <Link to={`/stores/${s.storeId}/config`}>Configure</Link>
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="hint">No stores match “{query}”.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
