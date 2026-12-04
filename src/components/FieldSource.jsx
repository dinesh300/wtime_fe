// Small tag under a standard field on the store screen: shows where the value comes from.
// source: { kind: "standard" | "override", text, onUse }
export default function FieldSource({ source }) {
  if (!source) return null;
  if (source.kind === "override") {
    return (
      <div className="source override">
        Store override (standard {source.text})
        <button type="button" className="link" onClick={source.onUse}>Use standard</button>
      </div>
    );
  }
  return <div className="source">Standard: {source.text}</div>;
}
