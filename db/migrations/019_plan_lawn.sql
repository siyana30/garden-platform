-- Lawns: an area of grass, suggested or drawn on the plan.
alter table plan_shapes drop constraint if exists plan_shapes_kind_check;
alter table plan_shapes add constraint plan_shapes_kind_check
  check (kind in ('boundary', 'building', 'patio', 'garage', 'tree', 'bed', 'other', 'path', 'entrance', 'lawn'));
