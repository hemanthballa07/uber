import {test, after} from "node:test";
import assert from "node:assert/strict";    // Built-in Node.js assertion library (uses strict === comparisons) to verify test outcomes
import request from "supertest";            //Simulates HTTP requests (GET, POST, etc.) to test API endpoints
import { randomUUID } from "node:crypto";
import app from "../src/app";
import {pool} from "../src/db";
import { create } from "node:domain";
import { response } from "express";
//----------------------------------------------------------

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
const testRiderIds:string[] = [riderId];
async function createTestRide(newRiderId: string = randomUUID()): Promise<string> {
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
//----------------------------------------------------------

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

test("Driver can complete the ride lifecycle", async ()=> {
     const rideId = await createTestRide();
     const driverId = randomUUID();

     await request(app)
        .post(`/rides/${rideId}/accept`)
        .send({driverId})
        .expect(200)

    const statuses = ["EN_ROUTE","ARRIVED","IN_PROGRESS","COMPLETED"];

    for (const status of statuses){
        const response = await request(app)
            .patch(`/rides/${rideId}/status`)
            .send({driverId, status})
            .expect(200)

        assert.equal(response.body.status, status);
    }

    const ride = await request(app)
        .get(`/rides/${rideId}`)
        .expect(200)
    
        assert.equal(ride.body.status,"COMPLETED");
});

test("Driver cannot skip ride states", async() =>{
    const rideId = await createTestRide();
    const driverId = randomUUID();

    await request(app)
        .post(`/rides/${rideId}/accept`)
        .send({driverId})
        .expect(200);

    await request(app)
        .patch(`/rides/${rideId}/status`)
        .send({driverId, status: "COMPLETED"})
        .expect(409)

    const ride = await request(app)
        .get(`/rides/${rideId}`)
        .expect(200)
    
        assert.equal(ride.body.status, "ACCEPTED");
});

test("Unassigned driver cannot update ride status", async () => {
    const rideId = await createTestRide();
    const driverId = randomUUID();
    await request(app)
        .post(`/rides/${rideId}/accept`)
        .send({ driverId })
        .expect(200);

    await request(app)
        .patch(`/rides/${rideId}/status`)
        .send({
            driverId: randomUUID(),
            status: "EN_ROUTE"
        })
        .expect(403);
});

test("Rider can cancel an accepted ride", async () => {
    const riderId = randomUUID();
    const driverId = randomUUID();
    const rideId = await createTestRide(riderId);

    await request(app)
        .post(`/rides/${rideId}/accept`)
        .send({driverId})
        .expect(200);

    const response = await request(app)
        .post(`/rides/${rideId}/cancel`)
        .send({riderId})
        .expect(200);

    assert.equal(response.body.status, "CANCELLED");

    const ride = await request(app)
        .get(`/rides/${rideId}`)
        .expect(200)
    
    assert.equal(response.body.status, "CANCELLED");

    //verify if the rider can book again
    const newRideId = await createTestRide(riderId);

    //verify if the driver is available again
    await request(app)
        .post(`/rides/${newRideId}/accept`)
        .send({driverId})
        .expect(200);

});

test("Rider cannot cancel someone else's ride",async ()=>{
    const rideId = await createTestRide();

    const response = await request(app)
        .post(`/rides/${rideId}/cancel`)
        .send({riderId: randomUUID()})
        .expect(403)
});

test("Rider cannot cancel an in-progress trip", async ()=> {
    const riderId = randomUUID();
    const driverId = randomUUID();
    const rideId = await createTestRide(riderId);

    const response = await request(app)
        .post(`/rides/${rideId}/accept`)
        .send({driverId})
        .expect(200)

    for (const status of ["EN_ROUTE","ARRIVED","IN_PROGRESS"]){
        await request(app)
            .patch(`/rides/${rideId}/status`)
            .send({driverId, status})
            .expect(200)
        

    }

    const res = await request(app)
        .post(`/rides/${rideId}/cancel`)
        .send({riderId})
        .expect(409)

});

test("Rider cannot create two active rides",async ()=>{
    const riderId = randomUUID();
    testRiderIds.push(riderId);

    const data = {
        ...rideData,
        riderId
    };

    const [response1, response2] = await Promise.all([
        request(app).post("/rides").send(data),
        request(app).post("/rides").send(data)
    
    ]);

    assert.deepEqual([response1.status, response2.status].sort(),[201,409])

});

test("Rejects an invalid ride status", async()=>{
    const response = await request(app)
        .patch(`/rides/${randomUUID()}/status`)
        .send({
            driverId: randomUUID(),
            status: "Hello"
        });

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "Invalid target status");

});

test("Rejects REQUESTED as a driver target status", async ()=>{
    const response = await request(app)
        .patch(`/rides/${randomUUID()}/status`)
        .send({
            driverId: randomUUID(),
            status: "REQUESTED"
        });

    assert.equal(response.status,400);
    assert.equal(response.body.error, "Invalid target status");
});

test("rejects a non-string ride status", async () => {
    const response = await request(app)
        .patch(`/rides/${randomUUID()}/status`)
        .send({
            driverId: randomUUID(),
            status: 123
        });

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "Invalid target status");
});

after(async () => {
    try {
        await pool.query("DELETE FROM rides WHERE rider_id = ANY($1::text[])",[testRiderIds]);
    } finally {
        await pool.end();
    }
});
