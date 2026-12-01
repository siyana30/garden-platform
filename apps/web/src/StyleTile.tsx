import type { StyleRecommendation } from "./api";
import "./style.css";

// Six leaves, filled up to the rating. Decorative: the number is not read out.
export function LeafRating({ value }: { value: number }) {
  return (
    <span className="leaf-rating" aria-hidden="true">
      {[1, 2, 3, 4, 5, 6].map((slot) => (
        <svg key={slot} viewBox="0 0 24 24" className={slot <= value ? "leaf on" : "leaf"}>
          <path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z" />
        </svg>
      ))}
    </span>
  );
}

// What a style tile shows: leaves, name, description and the lifestyle tags that apply.
// Used on the style step and on the overview, so both look the same.
export function StyleTileContent({
  name,
  description,
  rating,
}: {
  name: string;
  description: string;
  rating?: StyleRecommendation;
}) {
  return (
    <>
      {rating && <LeafRating value={rating.leaves} />}
      <strong>{name}</strong>
      <span>{description}</span>
      {rating && rating.tags.length > 0 && (
        <span className="style-tags">
          {rating.tags.map((tag) => (
            <span key={tag} className="style-tag">
              {tag}
            </span>
          ))}
        </span>
      )}
    </>
  );
}
