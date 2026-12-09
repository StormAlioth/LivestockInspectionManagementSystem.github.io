// Report data shaped exactly like the server's answers (see ReportController), based on the sample data.
const FILTERS = { species: null, date_from: null, date_to: null, farm_id: null }

export const LIVESTOCK_REPORT = {
  type: 'livestock', generated_at: '2026-11-30 10:15:00', filters: FILTERS, farm_label: 'All farms', truncated: false,
  summary: { total_animals: 530, total_records: 14, cows: 5, goats: 5, chickens: 520 },
  by_species: [{ species: 'COW', label: 'Cows', animals: 5, records: 5 }, { species: 'GOAT', label: 'Goats', animals: 5, records: 5 }, { species: 'CHICKEN', label: 'Chickens', animals: 520, records: 4 }],
  by_age_group: [{ label: 'Under 3 months', animals: 170, records: 2 }, { label: '3 to 11 months', animals: 351, records: 3 }, { label: '1 to 2 years', animals: 4, records: 4 }, { label: 'Over 2 years', animals: 5, records: 5 }],
  by_location: [
    { location: 'Coop A', farm_name: 'Ladang Ayam Maju Jaya', animals: 350, records: 2 }, { location: 'Coop B', farm_name: 'Ladang Ayam Maju Jaya', animals: 120, records: 1 },
    { location: 'Coop 1', farm_name: 'Ladang Ternakan Berkat', animals: 50, records: 1 }, { location: 'Barn A', farm_name: 'Ladang Ternakan Berkat', animals: 4, records: 4 },
  ],
  animals: [
    { tag_code: 'COW-001', name: 'Bella', species: 'COW', breed: 'Brahman', gender: 'FEMALE', quantity: 1, birth_date: '2023-07-01', acquisition_date: '2024-05-01', health_status: 'HEALTHY', location: 'Barn A', farm_name: 'Ladang Ternakan Berkat', latest_weight_kg: 448 },
    { tag_code: 'COW-004', name: 'Mawar', species: 'COW', breed: 'Friesian', gender: 'FEMALE', quantity: 1, birth_date: '2022-11-01', acquisition_date: '2023-11-01', health_status: 'SICK', location: 'Barn A', farm_name: 'Ladang Ternakan Berkat', latest_weight_kg: 498 },
    { tag_code: 'CHK-A-01', name: 'Layer Batch A1', species: 'CHICKEN', breed: 'Lohmann Brown', gender: null, quantity: 200, birth_date: '2026-06-01', acquisition_date: '2026-06-11', health_status: 'HEALTHY', location: 'Coop A', farm_name: 'Ladang Ayam Maju Jaya', latest_weight_kg: 1.95 },
    { tag_code: 'GOAT-099', name: null, species: 'GOAT', breed: 'Katjang, mixed', gender: 'MALE', quantity: 1, birth_date: '2025-01-01', acquisition_date: '2025-05-01', health_status: 'HEALTHY', location: null, farm_name: 'Ladang Kambing Sejahtera', latest_weight_kg: null },
  ],
}

export const HEALTH_REPORT = {
  type: 'health', generated_at: '2026-11-30 10:20:00', filters: FILTERS, farm_label: 'All farms',
  summary: { total: 14, healthy: 10, under_observation: 1, sick: 1, under_treatment: 1, quarantined: 1 },
  by_status: { HEALTHY: 10, UNDER_OBSERVATION: 1, SICK: 1, UNDER_TREATMENT: 1, QUARANTINED: 1 },
  sick_animals: [
    { tag_code: 'CHK-B-01', name: 'Broiler Batch B1', species: 'CHICKEN', health_status: 'QUARANTINED', since: '2026-11-27 08:00:00', disease: 'Newcastle Disease', farm_name: 'Ladang Ayam Maju Jaya' },
    { tag_code: 'COW-004', name: 'Mawar', species: 'COW', health_status: 'SICK', since: '2026-11-24 09:30:00', disease: 'Mastitis', farm_name: 'Ladang Ternakan Berkat' },
    { tag_code: 'GOAT-101', name: 'Selasih', species: 'GOAT', health_status: 'UNDER_TREATMENT', since: '2026-11-19 11:00:00', disease: null, farm_name: 'Ladang Kambing Sejahtera' },
  ],
  active_diseases: [{ disease_name: 'Newcastle Disease', cases: 1, severe: 1, moderate: 0, mild: 0 }, { disease_name: 'Mastitis', cases: 1, severe: 0, moderate: 1, mild: 0 }, { disease_name: 'Foot rot', cases: 1, severe: 0, moderate: 1, mild: 0 }],
  active_cases: [
    { disease_name: 'Newcastle Disease', severity: 'SEVERE', status: 'UNDER_TREATMENT', reported_on: '2026-11-26', tag_code: 'CHK-B-01', name: 'Broiler Batch B1', species: 'CHICKEN', farm_name: 'Ladang Ayam Maju Jaya' },
    { disease_name: 'Mastitis', severity: 'MODERATE', status: 'WARNING', reported_on: '2026-11-24', tag_code: 'COW-004', name: 'Mawar', species: 'COW', farm_name: 'Ladang Ternakan Berkat' },
    { disease_name: 'Foot rot', severity: 'MODERATE', status: 'UNDER_TREATMENT', reported_on: '2026-11-18', tag_code: 'GOAT-101', name: 'Selasih', species: 'GOAT', farm_name: 'Ladang Kambing Sejahtera' },
  ],
  period: { cases_reported: 6, cases_recovered: 3, inspections: 14 },
}

export const VACCINATION_REPORT = {
  type: 'vaccination', generated_at: '2026-11-30 10:25:00', filters: FILTERS, farm_label: 'All farms',
  summary: { completed: 9, due_soon: 2, scheduled: 3, overdue: 2 },
  upcoming: [
    { kind: 'Appointment', tag_code: 'COW-002', name: 'Comel', vaccine: 'Foot-and-Mouth Disease (FMD)', date: '2026-12-05', detail: 'Approved at 10:30' },
    { kind: 'Booster due', tag_code: 'CHK-F1-01', name: 'Broiler Batch 1', vaccine: 'Newcastle Disease (ND)', date: '2026-12-08', detail: 'Due soon' },
    { kind: 'Appointment', tag_code: 'COW-001', name: 'Bella', vaccine: 'Foot-and-Mouth Disease (FMD)', date: '2026-12-10', detail: 'Pending at 09:00' },
  ],
  overdue: [
    { tag_code: 'COW-002', name: 'Comel', vaccine: 'Foot-and-Mouth Disease (FMD)', booster_due_date: '2026-10-26', days_overdue: 35 },
    { tag_code: 'CHK-A-01', name: 'Layer Batch A1', vaccine: 'Newcastle Disease (ND)', booster_due_date: '2026-11-25', days_overdue: 5 },
  ],
  completed: [
    { tag_code: 'COW-003', name: 'Jaguh', vaccine: 'Foot-and-Mouth Disease (FMD)', administered_on: '2026-10-31', dosage: '2 ml', administered_by: 'Dr. Azman (Klinik Veterinar Jitra)', booster_due_date: '2027-04-29' },
    { tag_code: 'GOAT-001', name: 'Putih', vaccine: 'Brucellosis', administered_on: '2026-08-22', dosage: '1 ml', administered_by: null, booster_due_date: null },
  ],
}

export const EMPTY_LIVESTOCK = { ...LIVESTOCK_REPORT, summary: { total_animals: 0, total_records: 0, cows: 0, goats: 0, chickens: 0 },
  by_species: LIVESTOCK_REPORT.by_species.map((s) => ({ ...s, animals: 0, records: 0 })), by_age_group: LIVESTOCK_REPORT.by_age_group.map((g) => ({ ...g, animals: 0, records: 0 })), by_location: [], animals: [] }
