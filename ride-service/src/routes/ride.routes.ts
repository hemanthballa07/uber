import { Router } from "express";
import { randomUUID } from "node:crypto";
import { DatabaseError } from "pg";
import { pool } from "../db";
import { createRide } from "../controllers/ride.controller";
import { acceptRide } from "../controllers/ride.controller";
import { retriveRide } from "../controllers/ride.controller";
import { cancelRide } from "../controllers/ride.controller";
import { statusUpdate } from "../controllers/ride.controller";

const router = Router();




router.post("/", createRide);

//retreive a ride 
router.get("/:rideId", retriveRide);

router.post("/:rideId/accept", acceptRide);

router.post("/:rideId/cancel", cancelRide);

router.patch("/:rideId/status", statusUpdate);

export default router;