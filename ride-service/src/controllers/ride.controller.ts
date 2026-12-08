import { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { DatabaseError } from "pg";
import { pool } from "../db";
import { findRideById, insertRide, markRideAsCancelled, assignDriverToRide, updateRideStatusIfCurrent } from "../repositories/ride.repository";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
    const rideId = randomUUID();


    //now let's store the ride in the postgressql
    try {
        const ride = await insertRide(rideId, riderId, pickup, destination);
        return res.status(201).json({
            rideId: ride.id,
            status: ride.status
        });
    } catch (error) {
        if ( error instanceof DatabaseError && error.code === "23505" && error.constraint === "unique_active_rider") {
            return res.status(409).json({
                error: "Rider already has an active ride"
            });
        }

        console.error(error);
        return res.status(500).json({
            error: "Failed to create ride"
        });
    }

}

export async function acceptRide(req: Request, res: Response)
{
    const {rideId} = req.params;
    const {driverId} = req.body ?? {};

    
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



    try {
        const ride = await assignDriverToRide(driverId, rideId);
        if (!ride){
            const existingRide = await findRideById(rideId);
        
            if (!existingRide) {
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            return res.status(409).json({
                error: "Ride is no longer available"
            });

        }
        return res.status(200).json({
            rideId: ride.id,
            driverId: ride.driver_id,
            status: ride.status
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

export async function retrieveRide(req: Request, res: Response){
    const {rideId} = req.params;

    if (typeof rideId !== "string" || !uuidPattern.test(rideId)){
        return res.status(400).json({
            error: "Invalid ride ID"
        });
    }

    try {
        const ride = await findRideById(rideId);

        if (!ride) {
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        return res.status(200).json(ride);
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

    if ( typeof rideId !== "string" || !uuidPattern.test(rideId) || typeof riderId !== "string" || !riderId.trim()){
        return res.status(400).json({
            error: "Invalid ride ID or rider ID"
        });
    }


    try {
        const ride = await markRideAsCancelled(rideId, riderId);

        if (!ride){
            const existing = await findRideById(rideId);
            if (!existing){
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            if (existing.rider_id !== riderId){
                return res.status(403).json({
                    error: "Ride does not belong to this rider"
                });
            }

            return res.status(409).json({
                error: "Ride cannot be cancelled"
            });
        
        }

        return res.status(200).json({
            rideId: ride.id,
            status: ride.status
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

    if (typeof driverId !== "string" || typeof rideId !== "string" || !uuidPattern.test(driverId) || !uuidPattern.test(rideId)){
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



    try {
        const ride = await updateRideStatusIfCurrent(status, rideId, driverId, previousStatus);
        if (!ride){
            const existing = await findRideById(rideId);
            if (!existing){
                return res.status(404).json({
                    error: "Ride not found"
                });
            }

            if (existing.driver_id !== driverId.toLowerCase()){
                return res.status(403).json({
                    error: "Driver is not assigned to this ride"
                });
            }

            return res.status(409).json({
                error: "Invalid status transition"
            });
        }

        return res.status(200).json({
            rideId: ride.id,
            driverId: ride.driver_id,
            status: ride.status
        });


    } catch(error){
        console.error(error);
        return res.status(500).json({
            error: "Failed to update ride status"
        });
    }
};

