import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getStores, getStandard, saveStandard, getStoreConfig, saveStoreConfig, getSample } from "../api/api.js";
import { FIELDS, isStandard, pick, sameValue, toOverrides } from "../config/fields.js";
import { Camera, Clipboard, Sliders, Check } from "../components/Icons.jsx";
import CheckinTab from "./config/CheckinTab.jsx";
import PharmacyTab from "./config/PharmacyTab.jsx";
import RulesTab from "./config/RulesTab.jsx";

const TABS = [
  { key: "checkin", label: "Check-in side", button: "Update check-in side", Icon: Camera, Body: CheckinTab },
  { key: "pharmacy", label: "Pharmacy side", button: "Update pharmacy side", Icon: Clipboard, Body: PharmacyTab },
  { key: "rules", label: "Engine rules", button: "Update engine rules", Icon: Sliders, Body: RulesTab },
];

const copy = (x) => JSON.parse(JSON.stringify(x));
const countChanges = (a, b) => Object.keys(b).filter((k) => !sameValue(a[k], b[k])).length;

// mode "store": edit one store's effective values (saved as overrides).
// mode "standard": edit the company-wide standard values.
export default function Config({ mode }) {
  const { storeId } = useParams();
  const isStore = mode === "store";

  const [activeTab, setActiveTab] = useState("checkin");
  const [saved, setSaved] = useState(null); // per section: what the server has
  const [draft, setDraft] = useState(null); // per section: what's on screen
  const [standard, setStandard] = useState(null); // store mode: standard values for comparison
  const [storeName, setStoreName] = useState("");
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setSaved(null);
    setDraft(null);
    setBanner(null);
    setError(null);

    const sections = TABS.map((t) => t.key);
    const load = isStore
      ? Promise.all([...sections.map((s) => getStoreConfig(storeId, s)), getStores()]).then((res) => ({
          saved: Object.fromEntries(sections.map((s, i) => [s, res[i].effective])),
          standard: Object.fromEntries(sections.map((s, i) => [s, res[i].standard])),
          name: res[sections.length].find((s) => s.storeId === storeId)?.name ?? storeId,
        }))
      : Promise.all(sections.map((s) => getStandard(s))).then((res) => ({
          saved: Object.fromEntries(sections.map((s, i) => [s, res[i].config])),
        }));

    load
      .then((r) => {
        if (!active) return;
        setSaved(r.saved);
        setDraft(copy(r.saved));
        setStandard(r.standard ?? null);
        setStoreName(r.name ?? "");
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [isStore, storeId]);

  if (!saved) {
    return <main className="cfg">{error ? <p className="error">{error}</p> : <p>Loading…</p>}</main>;
  }

  const tab = TABS.find((t) => t.key === activeTab);
  const changes = (key) => countChanges(saved[key], draft[key]);
  const n = changes(activeTab);

  const edit = (section, patch) => {
    setBanner(null);
    setDraft((d) => ({ ...d, [section]: { ...d[section], ...patch } }));
  };

  // Props for one field of the active tab, incl. the "where does this value come from" tag.
  const fieldProps = (name, fmt = String) => {
    const value = draft[activeTab][name];
    const props = { value, onChange: (x) => edit(activeTab, { [name]: x }) };
    if (isStore && isStandard(activeTab, name)) {
      const std = standard[activeTab][name];
      if (sameValue(value, std)) {
        props.source = { kind: "standard", text: fmt(std) };
      } else {
        props.source = { kind: "override", text: fmt(std), onUse: () => edit(activeTab, { [name]: copy(std) }) };
      }
    }
    return props;
  };
  // Store-only fields exist only on the store screen.
  const show = (name) => isStore || isStandard(activeTab, name);

  const switchTab = (key) => {
    setActiveTab(key);
    setBanner(null);
    setError(null);
  };

  const update = async () => {
    setBusy(true);
    setError(null);
    try {
      let result;
      if (isStore) {
        const overrides = toOverrides(activeTab, draft[activeTab], standard[activeTab]);
        result = await saveStoreConfig(storeId, activeTab, overrides);
      } else {
        result = await saveStandard(activeTab, draft[activeTab]);
      }
      const config = isStore ? result.effective : result.config;
      setSaved((s) => ({ ...s, [activeTab]: config }));
      setDraft((d) => ({ ...d, [activeTab]: copy(config) }));
      if (isStore) {
        const w = result.wait;
        setBanner(
          w.changed
            ? `Updated · wait time is now ${w.currentMinutes} min (was ${w.previousMinutes} min)`
            : `Updated · wait time stays ${w.currentMinutes} min`
        );
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  // Draft only: shows as unsaved until Update.
  const reset = async () => {
    setError(null);
    setBanner(null);
    try {
      if (isStore) {
        // drop all overrides in this tab; store-only fields keep their values
        edit(activeTab, copy(pick(standard[activeTab], FIELDS[activeTab].standard)));
      } else {
        const sample = await getSample(activeTab);
        edit(activeTab, pick(sample, FIELDS[activeTab].standard));
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const Body = tab.Body;

  return (
    <main className="cfg">
      <h1 className="page-title">{isStore ? `Configuration · ${storeName}` : "Standard values (all stores)"}</h1>
      <div className="tabrow">
        <div className="tabs">
          {TABS.map(({ key, label, Icon }) => (
            <button key={key} className={`tab${key === activeTab ? " active" : ""}`} onClick={() => switchTab(key)}>
              <Icon />
              {label}
              {changes(key) > 0 && <span className="dot" />}
            </button>
          ))}
        </div>
        <div className="actions">
          <span className="status">
            <span className={`dot${n ? "" : " ok"}`} />
            {n ? `${n} unsaved change${n > 1 ? "s" : ""}` : "Saved"}
          </span>
          <button className="link" onClick={reset}>{isStore ? "Reset to standard" : "Reset"}</button>
          <button className="btn" disabled={!n || busy} onClick={update}>{tab.button}</button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="content">
        {banner && (
          <div className="banner"><Check />{banner}</div>
        )}
        <Body f={fieldProps} show={show} />
      </div>
    </main>
  );
}
