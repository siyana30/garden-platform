-- Textures for lawns and paths on the plan. "none" is the plain colour of the shape.
alter table plan_shapes add column if not exists texture text not null default 'none';
alter table plan_shapes drop constraint if exists plan_shapes_texture_check;
alter table plan_shapes add constraint plan_shapes_texture_check
  check (texture in ('none', 'grass', 'brick', 'stone', 'gravel'));
