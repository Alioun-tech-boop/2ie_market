-- Corrections documentaires du catalogue à partir du rapport officiel MESRI de suivi-contrôle IPES 2025.
-- Le rapport distingue les établissements classés, nouvellement autorisés, en suspension,
-- en difficulté, fermés ou fonctionnant sans autorisation. Une visite/mention dans le rapport
-- ne vaut donc pas, à elle seule, autorisation actuelle d'ouverture.
--
-- L'entrée ITMD présente dans le catalogue initial est désactivée : le rapport MESRI 2025
-- identifie un établissement de ce nom à Ouahigouya comme fonctionnant sans autorisation,
-- alors que l'entrée initiale était enregistrée à Ouagadougou. Elle ne doit pas être proposée
-- aux inscriptions tant que l'identité et l'autorisation ne sont pas vérifiées.

UPDATE "establishments"
SET "is_active" = false, "updated_at" = CURRENT_TIMESTAMP
WHERE "acronym" = 'ITMD'
  AND "name" = 'Institut privé des Technologies Modernes du Développement';

-- Normalisation de quelques libellés/acronymes selon le rapport MESRI 2025.
UPDATE "establishments"
SET "name" = 'Institut Supérieur de Formation Aline Césaire',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "name" = 'Institut Supérieur de Formation Aimé Césaire'
  AND "city" = 'Ouagadougou';

UPDATE "establishments"
SET "acronym" = 'INGRIDD', "updated_at" = CURRENT_TIMESTAMP
WHERE "name" = 'Institut de Gestion des Risques Industriels et du Développement Durable'
  AND "city" = 'Ouagadougou';

UPDATE "establishments"
SET "acronym" = 'UFRA', "updated_at" = CURRENT_TIMESTAMP
WHERE "name" = 'Université du Faso'
  AND "city" = 'Ziniaré';

-- Trois établissements figurant dans le classement officiel 2025 et absents du catalogue initial.
INSERT INTO "establishments" ("name", "acronym", "type", "sector", "city", "updated_at")
VALUES
  ('Institut Supérieur de Formation et de Développement', 'ISFD', 'INSTITUTE', 'PRIVATE', 'Ouagadougou', CURRENT_TIMESTAMP),
  ('Institut Supérieur de Management de Ouagadougou', 'ISM-Ouaga', 'INSTITUTE', 'PRIVATE', 'Ouagadougou', CURRENT_TIMESTAMP),
  ('Institut Supérieur Privé de l''Espoir', 'ISPE-Espoir', 'INSTITUTE', 'PRIVATE', 'Ouagadougou', CURRENT_TIMESTAMP)
ON CONFLICT ("name", "city") DO NOTHING;
