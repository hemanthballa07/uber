import { randomUUID } from "node:crypto";
import { findRideById, insertRide, markRideAsCancelled, assignDriverToRide, updateRideStatusIfCurrent } from "../repositories/ride.repository";

const previousStatuses = new Map<string, string>([
    ["EN_ROUTE","ACCEPTED"],
    ["ARRIVED","EN_ROUTE"],
    ["IN_PROGRESS","ARRIVED"],
    ["COMPLETED","IN_PROGRESS"]
]);

export async function createRide(riderId: string, pickup: {latitude: number, longitude: number}, destination: {latitude: number, longitude: number}){
    const rideId = randomUUID();

    const ride = await insertRide(rideId, riderId, pickup, destination);
    return ride;
}

export async function acceptRide(driverId: string, rideId: string){
    const ride = await assignDriverToRide(driverId, rideId);
    if (!ride){
        const existingRide = await findRideById(rideId);
    
        if (!existingRide) {
            return {outcome: "NOT_FOUND"} as const;
        } 

        return { outcome: "UNAVAILABLE"} as const;
    }
    return {outcome: "SUCCESS",ride} as const;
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

export async function statusUpdate(rideId: string, driverId: string, status: string){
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
            return {outcome: "FORBIDDEN"};
        }

        return {outcome: "INVALID_TRANSITION"} as const;
    }

    return {outcome: "SUCCESS",ride} as const;
}