CREATE TABLE rides (
    id UUID PRIMARY KEY,
    rider_id TEXT NOT NULL,
    driver_id UUID,

    pickup_latitude DOUBLE PRECISION NOT NULL
        CHECK (pickup_latitude BETWEEN -90 AND 90),
    
    pickup_longitude DOUBLE PRECISION NOT NULL
        CHECK (pickup_longitude BETWEEN -180 AND 180),
    
    destination_latitude DOUBLE PRECISION NOT NULL
        CHECK (pickup_latitude BETWEEN -90 AND 90),

    destination_longitude DOUBLE PRECISION NOT NULL
        CHECK (pickup_longitude BETWEEN -180 AND 180),

    status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED'
        CHECK ( status IN (
            'REQUESTED',
            'MATCHING' ,
            'ACCEPTED' ,
            'EN_ROUTE' ,
            'ARRIVED' ,
            'IN_PROGRESS' ,
            'COMPLETED' ,
            'CANCELLED'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)