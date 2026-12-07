import {test, after} from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import app from "../src/app";
import {pool} from "../src/db";
import { create } from "node:domain";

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

const testRiderIds = [riderId];
async function createTestRide(): Promise<string> {
    const newRiderId = randomUUID();
    testRiderIds.push(newRiderId);

    const response = await request(app)
        .post("/rides")
        .send({
            ...rideData,
            riderId: newRiderId
        })
        .expect(201);
    return response.body.rideId;


}

test("Two drivers cannot accept the same ride",async ()=>{
    const rideId = await createTestRide();
    const [response1, response2] = await Promise.all([
        request(app)
            .post(`/rides/${rideId}/accept`)
            .send({driverId: randomUUID()}),
        request(app)
            .post(`/rides/${rideId}/accept`)
            .send({driverId: randomUUID()})
        
    ]);

    const statuses = [response1.status, response2.status].sort();
    assert.deepEqual(statuses, [200, 409])
});

test("Driver cannot accept two active rides",async () => {
    const ride1 = await createTestRide();
    const ride2 = await createTestRide();
    const driverId = randomUUID();

    const [response1, response2] = await Promise.all([
        request(app)
            .post(`/rides/${ride1}/accept`)
            .send({driverId}),
        
        request(app)
            .post(`/rides/${ride2}/accept`)
            .send({driverId})
    ]);

    assert.deepEqual(
        [response1.status,response2.status].sort(),[200,409]
    );
});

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
        await pool.query("DELETE FROM rides WHERE rider_id = ANY($1::text[])",[testRiderIds]);
    } finally {
        await pool.end();
    }
});
