export interface Location {
    latitude: number,
    longitude: number
}

export const RIDE_STATUSES = [
    "REQUESTED",
    "MATCHING",
    "ACCEPTED",
    "EN_ROUTE",
    "ARRIVED",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED"
] as const;

export type RideStatus = typeof RIDE_STATUSES[number]; 

export function isRideStatus(value: unknown): value is RideStatus {
    return (
        typeof value === "string" &&
        RIDE_STATUSES.some(status => status === value )
    );
}