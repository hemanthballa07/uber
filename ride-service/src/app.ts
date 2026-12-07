import express from "express";
import { randomUUID } from "node:crypto";
import { pool } from "./db"
import { DatabaseError, Result } from "pg";
import { stat } from "node:fs";
import rideRoutes from "./routes/ride.routes";

const app = express();
app.use(express.json())



app.get("/health", (req, res) => {
    res.status(200).json({
        service: "ride-service",
        status: "healthy"
    });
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

});

app.use("/rides",rideRoutes);

export default app;