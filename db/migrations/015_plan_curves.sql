-- Curved shapes: the points are passed through by a smooth curve instead of straight edges.
alter table plan_shapes add column smooth boolean not null default false;
