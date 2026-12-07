CREATE UNIQUE INDEX unique_active_drivers
ON rides (driver_id)
WHERE status IN (
    'ACCEPTED',
    'EN_ROUTE',
    'ARRIVED',
    'IN_PROGRESS'
);