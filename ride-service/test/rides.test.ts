import {test, after} from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import app from "../src/app";
import {pool} from "../src/db";

if (process.env.PGDATABASE !== "uber_rides_test") {
    throw new Error("Tests must use the test database")
}

const riderId = randomUUID();
const rideData = {
    riderId,
    pickup: {
        latitude: 29.6436,
        longitude: -82.3549
    },
    destination: {
        latitude: 29.6516,
        longitude: -82.3248
    }
};

test("Create and retrieve a ride", async () => {
    const response = await request(app)
        .post("/rides")
        .send(rideData)
        .expect(201);

assert.equal(response.status, 201);
    
    const rideId = response.body.rideId;

    assert.ok(rideId);
    assert.equal(response.body.status, "REQUESTED");

    const ride = await request(app)
        .get(`/rides/${rideId}`)
        .expect(200)

    assert.equal(ride.body.id, rideId);
    assert.equal(ride.body.rider_id, riderId);
});

test("Reject a ride with missing fields",async () => {
    await request(app)
        .post("/rides")
        .send({})
        .expect(400)

});

after(async () => {
    try {
        await pool.query("DELETE FROM rides WHERE rider_id = $1",[riderId]);
    } finally {
        await pool.end();
    }
});
