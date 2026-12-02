-- Colour for "other" shapes (squares and circles). Null means the default colour.
alter table plan_shapes add column colour text check (colour in ('green', 'blue', 'red', 'yellow', 'purple'));
