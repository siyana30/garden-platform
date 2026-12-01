import { useEffect, useState, type KeyboardEvent } from "react";
import { searchPlaces, type PlaceResult } from "./api";
import "./place-search.css";

interface Props {
  onSelect: (place: PlaceResult) => void;
}

const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;

function describe(place: PlaceResult): string {
  return [place.admin1, place.country].filter(Boolean).join(", ");
}

// Search box with suggestions as you type, like a map app. Only places in Bulgaria are found.
export function PlaceSearch({ onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "empty" | "error">("idle");

  // Wait a moment after each keystroke, then ask the server. Old answers are ignored.
  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_CHARS) {
      setResults([]);
      setStatus("idle");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    const timer = setTimeout(() => {
      searchPlaces(text)
        .then((found) => {
          if (cancelled) return;
          setResults(found);
          setStatus(found.length > 0 ? "ready" : "empty");
        })
        .catch(() => {
          if (!cancelled) setStatus("error");
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  function pick(place: PlaceResult) {
    setQuery(place.name);
    setResults([]);
    setStatus("idle");
    onSelect(place);
  }

  // Enter picks the first suggestion, as in a map app.
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && results.length > 0) {
      event.preventDefault();
      pick(results[0]);
    }
  }

  const showList = query.trim().length >= MIN_CHARS;

  return (
    <div className="place-search">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search a village, town or address in Bulgaria"
        aria-label="Search for a place in Bulgaria"
        autoComplete="off"
        role="combobox"
        aria-expanded={showList && status !== "idle"}
        aria-controls="place-suggestions"
      />

      {showList && (
        <ul id="place-suggestions" className="place-suggestions" role="listbox">
          {status === "loading" && results.length === 0 && <li className="place-hint">Searching…</li>}
          {status === "empty" && <li className="place-hint">No place found in Bulgaria for “{query.trim()}”.</li>}
          {status === "error" && (
            <li className="place-hint">The place search is not available right now. Try again in a moment.</li>
          )}
          {results.map((place, i) => (
            <li key={`${place.latitude},${place.longitude},${i}`} role="option" aria-selected={i === 0}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(place)}>
                <span className="place-name">{place.name}</span>
                {describe(place) && <span className="place-region">{describe(place)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
