import express from "express";
import { randomUUID } from "node:crypto";
const app = express();
app.use(express.json())

app.listen(3001, () => {
    console.log("Ride service running on port 3001")
});
app.get("/health", (req, res) => {
    res.status(200).json({
        service: "ride-service",
        status: "healthy"
    });
});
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
app.post("/rides", (req,res)=>{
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
    return res.status(201).json({
        rideId,
        riderId,
        pickup,
        destination,
        status: "REQUESTED"
    });

});