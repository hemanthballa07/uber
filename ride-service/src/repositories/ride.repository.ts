import { pool } from "../db";
import type { Location, RideStatus } from "../types/ride.types";

export async function findRideById(rideId: string){
    const result = await pool.query(
        "SELECT * FROM rides WHERE id = $1",
        [rideId]
    );
    return result.rows[0] ?? null;
}

export async function insertRide(rideId: string, riderId: string, pickup: Location, destination: Location){
        const query = `
            INSERT INTO rides (
                id,
                rider_id,
                pickup_latitude,
                pickup_longitude,
                destination_latitude,
                destination_longitude
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id,status
        `;
        const values = [
            rideId,
            riderId,
            pickup.latitude,
            pickup.longitude,
            destination.latitude,
            destination.longitude
        ];

        const result = await pool.query(query, values);
        return result.rows[0];
}

export async function assignDriverToRide(driverId: string, rideId: string){
        const query =  `
        UPDATE rides
        SET driver_id = $1,
            status = 'ACCEPTED',
            updated_at = NOW()
        WHERE id = $2
            AND STATUS = 'REQUESTED'
            AND driver_id IS NULL
        RETURNING id, driver_id, status;
    `;
    const result =  await pool.query(query, [driverId, rideId]);
    return result.rows[0]
}

export async function markRideAsCancelled(rideId: string, riderId: string){
        const query = `
        UPDATE rides
        SET status = 'CANCELLED',
            updated_at = NOW()
        WHERE id = $1
            AND rider_id = $2
            AND status IN ('REQUESTED','MATCHING','ACCEPTED','EN_ROUTE','ARRIVED')
        RETURNING id, driver_id, status
    `;
    const result = await pool.query(query, [rideId, riderId]);
    return result.rows[0] ?? null;
}

export async function updateRideStatusIfCurrent(status: string, rideId: string, driverId: string, previousStatus: RideStatus){
    const query =`
        UPDATE rides
        SET status = $1,
            updated_at = NOW()
        WHERE id = $2
            AND driver_id = $3
            AND status = $4
        RETURNING id, driver_id, status
    `;
    const result = await pool.query(query,[status, rideId, driverId, previousStatus]);
    return result.rows[0] ?? null;
}