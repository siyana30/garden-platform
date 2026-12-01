import { LIFESTYLE_TAGS } from "./constants";
import "./tags.css";

interface Props {
  note: string;
  tags: string[];
  onNoteChange: (note: string) => void;
  onToggleTag: (tag: string) => void;
}

// A free-text note, with suggestion tags to select below it.
export function LifestyleField({ note, tags, onNoteChange, onToggleTag }: Props) {
  return (
    <div className="field">
      <span>Lifestyle</span>
      <textarea
        rows={3}
        maxLength={500}
        aria-label="Lifestyle notes"
        placeholder="How do they use their home and garden? Add anything the tags do not cover…"
        value={note}
        onChange={(e) => onNoteChange(e.target.value)}
      />
      <div className="tag-list" role="group" aria-label="Lifestyle suggestions">
        {LIFESTYLE_TAGS.map((tag) => {
          const selected = tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              className={selected ? "tag selected" : "tag"}
              aria-pressed={selected}
              onClick={() => onToggleTag(tag)}
            >
              {selected && <span aria-hidden="true">✓ </span>}
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
