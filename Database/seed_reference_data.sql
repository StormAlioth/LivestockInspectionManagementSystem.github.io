-- LIMS reference data (no personal or farm records).
-- Import AFTER Database/lims_schema.sql, into the same `lims` database.
-- Safe to run twice: existing vaccine names are skipped (the name column is unique).

INSERT IGNORE INTO `vaccine_types` (`name`, `species`, `booster_interval_days`, `is_active`) VALUES
('Foot-and-Mouth Disease (FMD)', 'COW',     180,  1),
('Hemorrhagic Septicemia (HS)',  'COW',     NULL, 1),
('Brucellosis',                  'GOAT',    NULL, 1),
('Newcastle Disease (ND)',       'CHICKEN', NULL, 1),
('Infectious Bronchitis (IB)',   'CHICKEN', NULL, 1);
