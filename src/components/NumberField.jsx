import { useId } from "react";
import FieldSource from "./FieldSource.jsx";

// type: "number" (default) or "time". Number inputs emit numbers ("" while empty).
export default function NumberField({ label, unit, hint, value, onChange, type = "number", step, source, disabled }) {
  const id = useId();
  const handle = (e) => {
    const v = e.target.value;
    onChange(type === "number" && v !== "" ? Number(v) : v);
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="inbox">
        <input id={id} type={type} step={step} min={type === "number" ? 0 : undefined} value={value ?? ""} onChange={handle} disabled={disabled} />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {hint && <div className="hint">{hint}</div>}
      <FieldSource source={source} />
    </div>
  );
}
