INSERT INTO "meeting_points" ("id", "site", "label", "description", "is_active", "created_at", "updated_at")
VALUES ('55555555-5555-4555-8555-555555555555', 'OUAGA', 'Paillote',
  'Point de rendez-vous à la Paillote du site de Ouaga.', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET "site" = EXCLUDED."site", "label" = EXCLUDED."label",
  "description" = EXCLUDED."description", "is_active" = TRUE, "updated_at" = CURRENT_TIMESTAMP;
