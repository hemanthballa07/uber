import {Pool} from "pg";
console.log("Database configuration:",{
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    user: process.env.PGUSER,
    database: process.env.PGDATABASE
});
export const pool = new Pool({
    connectionTimeoutMillis: 5000
});