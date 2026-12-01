BEGIN;

LOCK TABLE "CollectionRoute", "Sample" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMPORARY TABLE planned_sample_number_changes ON COMMIT DROP AS
WITH candidates AS (
  SELECT s.id, s."laboratoryId",
    row_number() OVER (PARTITION BY s."laboratoryId" ORDER BY s.id) AS position
  FROM "Sample" s
  WHERE s.active
    AND s."collectedAt" IS NULL
    AND s.status = 'Planejada'
    AND s.identification = 'CAM-' || s.id::text
    AND EXISTS (
      SELECT 1 FROM "CollectionBottle" b
      WHERE b."laboratoryId" = s."laboratoryId" AND b."sampleId" = s.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM "CollectionBottle" b
      JOIN "CollectionStop" st ON st."laboratoryId" = b."laboratoryId" AND st.id = b."stopId"
      JOIN "CollectionRoute" r ON r."laboratoryId" = st."laboratoryId" AND r.id = st."routeId"
      WHERE b."laboratoryId" = s."laboratoryId" AND b."sampleId" = s.id AND r."dispatchedAt" IS NOT NULL
    )
), available AS (
  SELECT lab."laboratoryId", lpad(n::text, 4, '0') AS identification,
    row_number() OVER (PARTITION BY lab."laboratoryId" ORDER BY n) AS position
  FROM (SELECT DISTINCT "laboratoryId" FROM candidates) lab
  CROSS JOIN generate_series(1, 9999) AS n
  WHERE NOT EXISTS (
    SELECT 1 FROM "Sample" s
    WHERE s."laboratoryId" = lab."laboratoryId" AND s.identification = lpad(n::text, 4, '0')
  )
)
SELECT candidates.id, candidates."laboratoryId", available.identification
FROM candidates LEFT JOIN available USING ("laboratoryId", position);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM planned_sample_number_changes WHERE identification IS NULL) THEN
    RAISE EXCEPTION 'Há um laboratório sem números de quatro dígitos suficientes para as amostras planejadas.';
  END IF;
END $$;

UPDATE "Sample" s SET identification = changes.identification
FROM planned_sample_number_changes changes
WHERE s.id = changes.id AND s."laboratoryId" = changes."laboratoryId";

COMMIT;
