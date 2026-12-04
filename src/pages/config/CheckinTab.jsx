import Card from "../../components/Card.jsx";
import NumberField from "../../components/NumberField.jsx";
import Switch from "../../components/Switch.jsx";
import { min, onOff } from "../../config/format.js";

// f(name, fmt) -> { value, onChange, source, disabled }; show(name) -> false for store-only fields on /standards
export default function CheckinTab({ f, show }) {
  const video = f("videoSource");
  return (
    <>
      <Card title="Check-in counter">
        <div className="grid">
          {show("windowsOpen") && (
            <NumberField label="Windows open" unit="windows" hint="How many counters are taking check-ins now." {...f("windowsOpen")} />
          )}
          <NumberField label="Check-in time per person" unit="min" step={0.5} hint="Time to take one customer's details."
            {...f("checkInMinutesPerPerson", min)} />
        </div>
      </Card>

      <Card title="Pickup type">
        <div className="grid">
          <NumberField label="URGENT promise" unit="min" hint="Time from check-in until the order should be ready."
            {...f("urgentPromiseMinutes", min)} />
        </div>
        <Switch label="Treat everyone in line as URGENT" hint="Pickup type is unknown until check-in."
          {...f("treatAllAsUrgent", onOff)} />
      </Card>

      <Card title="Camera">
        {show("videoSource") && (
          <div className="field">
            <label>Video source</label>
            <div className="seg">
              {[["LIVE_CAMERA", "Live camera"], ["SAMPLE_VIDEO", "Sample video"]].map(([val, text]) => (
                <button key={val} type="button" className={video.value === val ? "sel" : ""}
                  onClick={() => video.onChange(val)}>{text}</button>
              ))}
            </div>
          </div>
        )}
        <Switch label="Count a child with their adult" hint="A child joins the adult's party."
          {...f("countChildWithAdult", onOff)} />
        <Switch label="Don't count the person being served" hint="The customer at the counter isn't waiting."
          {...f("excludePersonBeingServed", onOff)} />
      </Card>
    </>
  );
}
