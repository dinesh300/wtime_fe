import FieldSource from "./FieldSource.jsx";

export default function Switch({ label, hint, value, onChange, source, disabled }) {
  return (
    <div className="switch-row">
      <div>
        <div className="l">{label}</div>
        {hint && <div className="hint">{hint}</div>}
        <FieldSource source={source} />
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={!!value}
        aria-label={label}
        disabled={disabled}
        className={`switch${value ? " on" : ""}`}
        onClick={() => onChange(!value)}
      />
    </div>
  );
}
