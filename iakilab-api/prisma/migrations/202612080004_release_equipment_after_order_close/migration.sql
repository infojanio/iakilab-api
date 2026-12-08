-- Reconcile open reservations from completed routes after all linked orders have closed.
WITH open_completed_routes AS (
    SELECT DISTINCT route."laboratoryId", route.id, route."completedAt"
    FROM "CollectionRoute" route
    JOIN "FieldDeviceAllocation" allocation
      ON allocation."laboratoryId" = route."laboratoryId"
     AND allocation."routeId" = route.id
    WHERE route."completedAt" IS NOT NULL AND allocation."returnedAt" IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM "CollectionStop" stop
          WHERE stop."laboratoryId" = route."laboratoryId" AND stop."routeId" = route.id
            AND stop.outcome IS NULL
      )
), linked_orders AS (
    SELECT route."laboratoryId", route.id AS "routeId", links."orderId"
    FROM open_completed_routes route
    JOIN "CollectionStop" stop ON stop."laboratoryId" = route."laboratoryId" AND stop."routeId" = route.id
    CROSS JOIN LATERAL (
        SELECT stop."serviceOrderId" AS "orderId"
        UNION
        SELECT sample."serviceOrderId" FROM "Sample" sample
        WHERE sample."laboratoryId" = stop."laboratoryId" AND sample.id = stop."sampleId"
        UNION
        SELECT sample."serviceOrderId" FROM "CollectionBottle" bottle
        JOIN "Sample" sample ON sample."laboratoryId" = bottle."laboratoryId" AND sample.id = bottle."sampleId"
        WHERE bottle."laboratoryId" = stop."laboratoryId" AND bottle."stopId" = stop.id
    ) links
    WHERE links."orderId" IS NOT NULL
), closed_routes AS (
    SELECT route."laboratoryId", route.id, GREATEST(route."completedAt", MAX(os."operationalClosedAt")) AS "releasedAt"
    FROM open_completed_routes route
    JOIN linked_orders link ON link."laboratoryId" = route."laboratoryId" AND link."routeId" = route.id
    JOIN "ServiceOrder" os ON os."laboratoryId" = link."laboratoryId" AND os.id = link."orderId"
    GROUP BY route."laboratoryId", route.id, route."completedAt"
    HAVING BOOL_AND(os."operationalClosedAt" IS NOT NULL)
)
UPDATE "FieldDeviceAllocation" allocation
SET "returnedAt" = GREATEST(route."releasedAt", allocation."deliveredAt"),
    "returnedBy" = 'Sistema',
    "returnCondition" = 'Liberação automática após encerramento da OS'
FROM closed_routes route
WHERE allocation."laboratoryId" = route."laboratoryId" AND allocation."routeId" = route.id
  AND allocation."returnedAt" IS NULL;
