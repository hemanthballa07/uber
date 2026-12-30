import { randomUUID } from "node:crypto";
import { findRideById, insertRide, markRideAsCancelled, assignDriverToRide, updateRideStatusIfCurrent } from "../repositories/ride.repository";
import { isRideStatus, type Location, type RideStatus } from "../types/ride.types";
import { DatabaseError } from "pg";
//----------------------------------

const previousStatuses = new Map<RideStatus, RideStatus>([
    ["EN_ROUTE","ACCEPTED"],
    ["ARRIVED","EN_ROUTE"],
    ["IN_PROGRESS","ARRIVED"],
    ["COMPLETED","IN_PROGRESS"]
]);

export async function createRide(riderId: string, pickup: Location, destination: Location){
    const rideId = randomUUID();
    try {
        const ride = await insertRide(rideId, riderId, pickup, destination);
        return { outcome: "SUCCESS", ride} as const;
    } catch (e){
        if (e instanceof DatabaseError && e.code === "23505" && e.constraint === "unique_active_rider") {
            return {outcome: "RIDER_ALREADY_HAS_ACTIVE_RIDE"} as const;
        }

        throw e;
    }
}

export async function acceptRide(driverId: string, rideId: string){
    let ride: Awaited<ReturnType<typeof assignDriverToRide>>;
    try {
        ride = await assignDriverToRide(driverId, rideId);
    } catch (e) {
        if (
            e instanceof DatabaseError &&
            e.code === "23505" &&
            e.constraint === "unique_active_drivers"
        
        ) {
            return { outcome: "DRIVER_ALREADY_HAS_ACTIVE_RIDE" } as const;
        }
        throw e;
    }

    if (!ride){
        const existingRide = await findRideById(rideId);
    
        if (!existingRide) {
            return {outcome: "NOT_FOUND"} as const;
        } 

        return { outcome: "UNAVAILABLE"} as const;
    }
    return {outcome: "SUCCESS", ride} as const;
}

export async function retrieveRide(rideId: string){
     const ride = await findRideById(rideId);
     return ride;

}

export async function cancelRide(rideId: string, riderId: string){
    const ride = await markRideAsCancelled(rideId, riderId);
        if (!ride){
            const existing = await findRideById(rideId);
            if (!existing){
                return { outcome: "NOT_FOUND" } as const;
            }

            if (existing.rider_id !== riderId){
                return { outcome: "FORBIDDEN" } as const;
            }

            return { outcome: "NOT_CANCELLABLE" } as const;
        
        }

        return { outcome: "SUCCESS", ride} as const;
}

export async function statusUpdate(rideId: string, driverId: string, status: unknown){

    if (!isRideStatus(status)){
        return { outcome: "INVALID_STATUS"} as const;
    }

    const previousStatus = previousStatuses.get(status);

    if (!previousStatus){
        return {outcome: "INVALID_STATUS"} as const;
    }
    const ride = await updateRideStatusIfCurrent(status, rideId, driverId, previousStatus);
    if (!ride){
        const existing = await findRideById(rideId);
        if (!existing){
            return {outcome: "NOT_FOUND"} as const;
        }

        if (existing.driver_id !== driverId.toLowerCase()){
            return {outcome: "FORBIDDEN"} as const;
        } 

        return {outcome: "INVALID_TRANSITION"} as const;
    }

    return {outcome: "SUCCESS",ride} as const;
}