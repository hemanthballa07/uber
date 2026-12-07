import { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { DatabaseError } from "pg";
import { pool } from "../db";

const previousStatuses = new Map<string, string>([
    ["EN_ROUTE","ACCEPTED"],
    ["ARRIVED","EN_ROUTE"],
    ["IN_PROGRESS","ARRIVED"],
    ["COMPLETED","IN_PROGRESS"]
]);

function isValidLocation(location: any): boolean {
    return (
        location != null && 
        typeof location.latitude === "number" &&
        typeof location.longitude === "number" &&
        location.latitude >= -90 &&
        location.latitude <= 90 &&
        location.longitude >= -180 &&
        location.longitude <= 180
    );
}
export async function createRide(req: Request,res: Response){
    const {riderId, pickup, destination} = req.body ?? {};
    if (!riderId || !pickup || !destination){
        return res.status(400).json({
            error: "Missing required fields"
        });
    }

    if (!isValidLocation(pickup) || !isValidLocation(destination)){
        return res.status(400).json({
            error: "Invalid location coordinates"
        });
    }
    const rideId = randomUUID()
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

    //now let's store the ride in the postgressql
    try {
        const result = await pool.query(query, values);
        return res.status(201).json({
            rideId: result.rows[0].id,
            status: result.rows[0].status
        });
    } catch (error) {
        if ( error instanceof DatabaseError && error.code === "23505" && error.constraint === "unique_active_rider") {
            return res.status(409).json({
                error: "Rider already has an active ride"
            });
        }

        console.error(error);
        return res.status(500).json({
            errro: "Failed to create ride"
        });
    }

}

export async function acceptRide(req: Request, res: Response)
{
    const {rideId} = req.params;
    const {driverId} = req.body ?? {};

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (
        typeof driverId !== "string" ||
        typeof rideId !== "string" ||
        !uuidPattern.test(driverId) ||
        !uuidPattern.test(rideId)
    ){
        return res.status(400).json({
            error: "Invalid ride ID or driver ID"
        });
    }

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

    try {
        const result =  await pool.query(query, [driverId, rideId]);
        if (result.rowCount === 0){
            const existingRide = await pool.query(
            "SELECT id FROM rides WHERE id = $1",
            [rideId]
            );
        
            if (existingRide.rows.length === 0) {
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            return res.status(409).json({
                error: "Ride is no longer available"
            });

        }
        return res.status(200).json({
            rideId: result.rows[0].id,
            driverId: result.rows[0].driver_id,
            status: result.rows[0].status
        });
    } catch (error) {
        if (
            error instanceof DatabaseError &&
            error.code === "23505" &&
            error.constraint === "unique_active_drivers"
        
        ) {
            return res.status(409).json({
                error: "Driver already has an active ride"
            });
        }

        console.error(error);
        return res.status(500).json({
            error: "Failed to accept ride"
        });

    }
};

export async function retriveRide(req: Request, res: Response){
    const {rideId} = req.params;
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (typeof rideId !== "string" || !uuidPattern.test(rideId)){
        return res.status(400).json({
            error: "Invalid ride ID"
        });
    }

    try {
        const result = await pool.query(
            "SELECT * FROM rides WHERE id = $1",
            [rideId]

        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Failed to retrieve ride"
        });
    }

};

export async function cancelRide(req: Request, res: Response){
    const {rideId} = req.params;
    const {riderId} = req.body ?? {};

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if ( typeof rideId !== "string" || !uuidPattern.test(rideId) || typeof riderId !== "string" || !riderId.trim()){
        return res.status(400).json({
            error: "Invalid ride ID or rider ID"
        });
    }

    const query = `
        UPDATE rides
        SET status = 'CANCELLED',
            updated_at = NOW()
        WHERE id = $1
            AND rider_id = $2
            AND status IN ('REQUESTED','MATCHING','ACCEPTED','EN_ROUTE','ARRIVED')
        RETURNING id, driver_id, status
    `;
    try {
        const result = await pool.query(query, [rideId, riderId]);

        if (result.rowCount === 0){
            const existing = await pool.query("SELECT rider_id FROM rides WHERE id = $1",[rideId])
            if (existing.rows.length === 0){
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            if (existing.rows[0].rider_id !== riderId){
                return res.status(403).json({
                    error: "Ride does not belong to this rider"
                });
            }

            return res.status(409).json({
                error: "Ride cannot be cancelled"
            });
        
        }

        return res.status(200).json({
            rideId: result.rows[0].id,
            status: result.rows[0].status
        });
    } catch (e){
        console.error(e);
        return res.status(500).json({
            error: "Failed to cancel ride"
        });
    }
};

export async function statusUpdate(req: Request, res: Response){
    const {rideId} = req.params;
    const {driverId, status} = req.body ?? {};

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (!uuidPattern.test(driverId || !uuidPattern.test(rideId) || typeof driverId !== "string")){
        return res.status(400).json({
            error: "Invalid ride ID or driver ID"
        });
    }

    const previousStatus = previousStatuses.get(status);
    if (!previousStatus){
        return res.status(400).json({
            error: "Invalid target status"
        });
    }

    const query =`
        UPDATE rides
        SET status = $1,
            updated_at = NOW()
        WHERE id = $2
            AND driver_id = $3
            AND status = $4
        RETURNING id, driver_id, status
    `;

    try {
        const result = await pool.query(query,[status, rideId, driverId, previousStatus]);
        if (result.rowCount === 0){
            const existing = await pool.query("SELECT driver_id FROM rides WHERE id = $1",[rideId]);
            if (existing.rows.length === 0){
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            if (existing.rows[0].driver_id !== driverId.toLowerCase()){
                return res.status(403).json({
                    error: "Driver is not assigned to this ride"
                });
            }

            return res.status(409).json({
                error: "Invalid status transition"
            });
        }

        return res.status(200).json({
            rideId: result.rows[0].id,
            driverId: result.rows[0].driver_id,
            status: result.rows[0].status
        });


    } catch(error){
        console.error(error);
        return res.status(500).json({
            error: "Failed to update ride status"
        });
    }
};

