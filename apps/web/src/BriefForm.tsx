import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { ApiError, createBrief, updateBrief, type Brief, type BriefInput } from "./api";
import { BudgetRangeSlider } from "./BudgetRangeSlider";
import {
  BUDGET_MAX,
  BUDGET_MIN,
  BUDGET_STEP,
  HOUSEHOLD_MAX,
  HOUSEHOLD_MIN,
  LIFESTYLE_TAGS,
  ZONE_OPTIONS,
} from "./constants";
import { LifestyleField } from "./LifestyleField";
import { MaintenanceSlider } from "./MaintenanceSlider";
import { NumberStepper } from "./NumberStepper";
import { ZoneTabs } from "./ZoneTabs";
import "./sliders.css";

interface Props {
  brief: Brief | null;
  onNext: (brief: Brief) => void;
  // Lets the page save this brief before the user leaves through the step bar or the projects link.
  flushRef: MutableRefObject<() => Promise<Brief | null>>;
}

const emptyForm: BriefInput = {
  clientName: "",
  householdSize: 2,
  lifestyle: "",
  lifestyleTags: [],
  zonesWanted: [],
  budgetMin: BUDGET_MIN,
  budgetMax: BUDGET_MAX,
  currency: "EUR",
  maintenanceTolerance: "medium",
};

// Keep a budget on the slider's grid. Older briefs may have no budget, or one outside the range.
function toSliderValue(value: number | null, fallback: number): number {
  if (value === null) return fallback;
  const stepped = Math.round(value / BUDGET_STEP) * BUDGET_STEP;
  return Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, stepped));
}

function toInput(brief: Brief): BriefInput {
  const min = toSliderValue(brief.budgetMin, BUDGET_MIN);
  return {
    clientName: brief.clientName,
    householdSize: brief.householdSize,
    lifestyle: brief.lifestyle,
    lifestyleTags: brief.lifestyleTags.filter((tag) => LIFESTYLE_TAGS.includes(tag)),
    // Drop zone names from the old list, which the API no longer accepts.
    zonesWanted: brief.zonesWanted.filter((zone) => ZONE_OPTIONS.includes(zone)),
    budgetMin: min,
    budgetMax: Math.max(min, toSliderValue(brief.budgetMax, BUDGET_MAX)),
    currency: brief.currency,
    maintenanceTolerance: brief.maintenanceTolerance,
  };
}

export function BriefForm({ brief, onNext, flushRef }: Props) {
  const [form, setForm] = useState<BriefInput>(brief ? toInput(brief) : emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const errorRef = useRef<HTMLParagraphElement>(null);

  // The brief is saved as the user types, so nothing is lost. The latest values and the saved
  // project live in refs, so saves run one after another and always send what is current.
  // The last saved values, so an untouched form is never saved (a new project starts empty).
  const formRef = useRef(form);
  const briefRef = useRef<Brief | null>(brief);
  const savedSnapshot = useRef(JSON.stringify(brief ? toInput(brief) : emptyForm));
  const queue = useRef<Promise<Brief | null>>(Promise.resolve(brief));
  const timer = useRef<number | undefined>(undefined);

  const isDirty = () => JSON.stringify(formRef.current) !== savedSnapshot.current;

  // Bring the message into view, so a problem near the top or bottom of the form is seen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  // Every change saves a moment later, once the user pauses.
  useEffect(() => {
    formRef.current = form;
    if (!isDirty()) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void enqueue(false), 600);
    // enqueue reads only refs, so it does not need to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  // Leaving the page saves anything still pending.
  useEffect(() => {
    return () => {
      window.clearTimeout(timer.current);
      if (isDirty()) void enqueue(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function persistOnce(): Promise<Brief | null> {
    const payload = formRef.current;
    const snapshot = JSON.stringify(payload);
    setStatus("saving");
    try {
      const saved = briefRef.current
        ? await updateBrief(briefRef.current.id, payload)
        : await createBrief(payload);
      briefRef.current = saved;
      savedSnapshot.current = snapshot;
      setStatus("saved");
      setError(null);
      return saved;
    } catch (err) {
      setStatus("idle");
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof TypeError) {
        // fetch() itself failed: the API is not reachable.
        setError("Cannot reach the server. Check that the API is running.");
      } else {
        setError("Could not save the brief. Please try again.");
      }
      console.error("Save brief failed:", err);
      return null;
    }
  }

  // Queues a save behind any save still running. With force, it saves even when nothing changed,
  // which is how a brand-new project gets created when the user moves on straight away.
  function enqueue(force: boolean): Promise<Brief | null> {
    queue.current = queue.current.then(() => (force || isDirty() ? persistOnce() : briefRef.current));
    return queue.current;
  }

  // Waits for pending saves, then saves whatever is not saved yet.
  async function flush(force: boolean): Promise<Brief | null> {
    window.clearTimeout(timer.current);
    return enqueue(force);
  }

  // Keep the page's handle pointing at this form's save.
  flushRef.current = () => flush(false);

  // Next step saves now, then opens the site map.
  async function handleNext() {
    const saved = await flush(true);
    if (saved) onNext(saved);
  }

  const update = <K extends keyof BriefInput>(key: K, value: BriefInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function toggleTag(tag: string) {
    setForm((current) => ({
      ...current,
      lifestyleTags: current.lifestyleTags.includes(tag)
        ? current.lifestyleTags.filter((t) => t !== tag)
        : [...current.lifestyleTags, tag],
    }));
  }

  function toggleZone(zone: string) {
    setForm((current) => ({
      ...current,
      zonesWanted: current.zonesWanted.includes(zone)
        ? current.zonesWanted.filter((z) => z !== zone)
        : [...current.zonesWanted, zone],
    }));
  }

  const saveLabel = status === "saving" ? "Saving…" : status === "saved" ? "All changes saved" : "";

  return (
    <div className="card form">
      <div className="toolbar">
        <h2>Brief</h2>
        <span className="muted small" role="status">{saveLabel}</span>
      </div>

      <label>
        Client name
        <input maxLength={120} value={form.clientName} onChange={(e) => update("clientName", e.target.value)} />
      </label>

      <div className="field">
        <span>Household size</span>
        <NumberStepper
          label="household size"
          value={form.householdSize}
          min={HOUSEHOLD_MIN}
          max={HOUSEHOLD_MAX}
          onChange={(value) => update("householdSize", value)}
        />
      </div>

      <LifestyleField
        note={form.lifestyle}
        tags={form.lifestyleTags}
        onNoteChange={(note) => update("lifestyle", note)}
        onToggleTag={toggleTag}
      />

      <fieldset>
        <legend>Zones wanted</legend>
        <ZoneTabs selected={form.zonesWanted} onToggle={toggleZone} />
      </fieldset>

      <fieldset>
        <legend>Budget range (EUR, from 500 to 50,000)</legend>
        <BudgetRangeSlider
          min={form.budgetMin}
          max={form.budgetMax}
          onChange={(min, max) => setForm((current) => ({ ...current, budgetMin: min, budgetMax: max }))}
        />
      </fieldset>

      <fieldset>
        <legend>Maintenance tolerance</legend>
        <MaintenanceSlider
          value={form.maintenanceTolerance}
          onChange={(level) => update("maintenanceTolerance", level)}
        />
      </fieldset>

      {error && (
        <p className="error" role="alert" ref={errorRef}>
          {error}
        </p>
      )}

      <div className="actions form-footer">
        <button type="button" onClick={() => void handleNext()} disabled={status === "saving"}>
          Next step: Site map →
        </button>
      </div>
    </div>
  );
}
