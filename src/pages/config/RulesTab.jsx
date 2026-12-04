import Card from "../../components/Card.jsx";
import NumberField from "../../components/NumberField.jsx";
import { min } from "../../config/format.js";

export default function RulesTab({ f, show }) {
  return (
    <>
      <Card title="Limits">
        <div className="grid row3">
          <NumberField label="Minimum wait shown" unit="min" hint="The screen never shows less than this."
            {...f("minimumWaitMinutes", min)} />
          {show("storeCloseTime") && (
            <NumberField label="Store closing time" type="time" hint="After this, same-day pickup isn't promised."
              {...f("storeCloseTime")} />
          )}
          <NumberField label="Alert staff when late by" unit="min" hint="Notify the pharmacist above this many minutes."
            {...f("alertWhenLateByMinutes", min)} />
        </div>
      </Card>

      <Card title="Backlog limit">
        <span style={{ fontSize: 14 }}>Maximum backlog before the store stops promising times.</span>
        <span className="tag">Needs clarification</span>
      </Card>
    </>
  );
}
