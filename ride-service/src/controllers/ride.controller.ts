import { Request, Response } from "express";
import { DatabaseError } from "pg";
import * as rideService from "../services/ride.service";
import type { Location } from "../types/ride.types";
//-------------
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidLocation(location: unknown): location is Location {
    return (
        typeof location === "object" &&
        location != null && 
        "latitude" in location && 
        "longitude" in location &&
        typeof location.latitude === "number" &&
        typeof location.longitude === "number" &&
        location.latitude >= -90 &&
        location.latitude <= 90 &&
        location.longitude >= -180 &&
        location.longitude <= 180
    );
}
//-------------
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


    //now let's store the ride in the postgressql
    try {
        const result = await rideService.createRide(riderId, pickup, destination);
        if (result.outcome === "RIDER_ALREADY_HAS_ACTIVE_RIDE"){
            return res.status(409).json({ 
                error: "Rider already has an active ride"
            });
        }
        return res.status(201).json({
            rideId: result.ride.id,
            status: result.ride.status
        });
    } catch (e) {
        console.error(e);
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
        const result = await rideService.acceptRide(driverId, rideId);
        if (result.outcome === "NOT_FOUND") {
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        if (result.outcome === "UNAVAILABLE") {
            return res.status(409).json({
                error: "Ride is no longer available"
            });
        }
        
        if (result.outcome === "DRIVER_ALREADY_HAS_ACTIVE_RIDE") {
            return res.status(409).json({
                error: "Driver already has an active ride"
            });
        }

        return res.status(200).json({
            rideId: result.ride.id,
            driverId: result.ride.driver_id,
            status: result.ride.status
        });
    } catch (error) {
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
        const result = await rideService.retrieveRide(rideId);

        if (!result) {
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        return res.status(200).json(result);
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
        const result = await rideService.cancelRide(rideId, riderId);

        if (result.outcome === "NOT_FOUND"){
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        if (result.outcome === "FORBIDDEN"){
            return res.status(403).json({
                error: "Ride does not belong to this rider"
            });
        }
        if (result.outcome === "NOT_CANCELLABLE"){
            return res.status(409).json({
                error: "Ride cannot be cancelled"
            });
        }


        return res.status(200).json({
            rideId: result.ride.id,
            status: result.ride.status
        });
    } catch (e){
        console.error(e);
        return res.status(500).json({
            error: "Failed to cancel ride"
        });
    }
}

export async function statusUpdate(req: Request, res: Response){
    const {rideId} = req.params;
    const {driverId, status} = req.body ?? {};
    
    if (typeof driverId !== "string" || typeof rideId !== "string" || !uuidPattern.test(driverId) || !uuidPattern.test(rideId)){
        return res.status(400).json({
            error: "Invalid ride ID or driver ID"
        });
    }


    try {
        const result = await rideService.statusUpdate(rideId, driverId, status);
        if (result.outcome === "INVALID_STATUS"){
            return res.status(400).json({
                error: "Invalid target status"
            });
        }

        if (result.outcome === "NOT_FOUND"){
            return res.status(404).json({
                error: "Ride not found"
            });
        }

        if (result.outcome === "FORBIDDEN"){
            return res.status(403).json({
                error: "Driver is not assigned to this ride"
            });
        }
        if (result.outcome === "INVALID_TRANSITION"){
            return res.status(409).json({
                error: "Invalid status transition"
            });
        }
    

        return res.status(200).json({
            rideId: result.ride.id,
            driverId: result.ride.driver_id,
            status: result.ride.status
        });



    } catch(error){
        console.error(error);
        return res.status(500).json({
            error: "Failed to update ride status"
        });
    }
};

