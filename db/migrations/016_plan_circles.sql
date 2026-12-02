-- Circles: an "other" shape drawn as a perfect circle, sized by its radius in metres (like a tree crown).
alter table plan_shapes add column circle boolean not null default false;
