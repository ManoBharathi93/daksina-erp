ALTER TABLE workshop_movements DROP CONSTRAINT IF EXISTS workshop_movement_kind_check;
ALTER TABLE workshop_movements ADD CONSTRAINT workshop_movement_kind_check CHECK (kind IN ('inward','outward','consumption','production','dispatch'));
