import Card from "../../components/Card.jsx";
import NumberField from "../../components/NumberField.jsx";
import FieldSource from "../../components/FieldSource.jsx";
import { perMin, rx } from "../../config/format.js";

const TYPES = [
  ["URGENT", "URGENT"],
  ["SAME_DAY", "Same day"],
  ["WAITER", "Waiter"],
  ["FUTURE", "Future order"],
  ["MAIL_ORDER", "Mail order"],
];
const listText = (list) => TYPES.filter(([k]) => list.includes(k)).map(([, l]) => l).join(", ") || "none";

export default function PharmacyTab({ f, show }) {
  const types = f("includedPickupTypes", listText);
  const toggle = (key) => {
    const list = types.value;
    types.onChange(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  };

  return (
    <>
      {show("latestPromiseTime") && (
        <Card title="Orders & promise">
          <div className="grid">
            <NumberField label="Latest promise time" type="time" hint="The latest ready time already promised to a priority order."
              {...f("latestPromiseTime")} />
            <NumberField label="Late backlog" unit="Rx" hint="Prescriptions already past their promise time."
              {...f("lateBacklogRx")} />
          </div>
        </Card>
      )}

      <Card title="Pharmacy staff">
        <div className="grid row3">
          {show("pharmacistsOnShift") && <NumberField label="Pharmacists on shift" unit="people" {...f("pharmacistsOnShift")} />}
          <NumberField label="Prescriptions per pharmacist" unit="per min" step={0.1} {...f("rxPerPharmacistPerMinute", perMin)} />
          <NumberField label="Prescriptions per customer" unit="Rx" step={0.5} {...f("avgRxPerCustomer", rx)} />
        </div>
      </Card>

      <Card title="Pickup types included">
        <div className="hint" style={{ marginTop: -8 }}>Tap to include or exclude a pickup type from the backlog.</div>
        <div className="chips">
          {TYPES.map(([key, label]) => {
            const on = types.value.includes(key);
            return (
              <button key={key} type="button" disabled={types.disabled} className={`chip${on ? " on" : ""}`} onClick={() => toggle(key)}>
                {on ? "✓" : "+"} {label}
              </button>
            );
          })}
        </div>
        <FieldSource source={types.source} />
      </Card>
    </>
  );
}
