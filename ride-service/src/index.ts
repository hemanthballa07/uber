import express from "express";
import { randomUUID } from "node:crypto";
import { pool } from "./db"
const app = express();
app.use(express.json())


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
app.post("/rides", async (req,res)=>{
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
        console.error(error);
        return res.status(500).json({
            error: "Failed to create ride"
        });
    }

});

//retreive a ride 
app.get("/rides/:rideId", async (req,res)=>{
    const {rideId} = req.params;
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (!uuidPattern.test(rideId)){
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

});


app.get("/ready", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        res.status(200).json({
            database: "connected"
        });
    } catch (error) {
        console.log(error)
        res.status(503).json({

            database: "unavailable :)"
        });
    }

})

app.listen(3001, () => {
    console.log("Ride service running on port 3001")

});