# Employee Management System - backend

Express + MongoDB API for the Employee Management System demo.

## What it needs

Environment variables (Vercel project settings, or a local `config.env`):

- `DB_URI` - MongoDB connection string, including the database name
- `JWT_SECRET_KEY` - secret used to sign login tokens
- `JWT_EXPIRE_TIME` - token lifetime, for example `30d`
- `NODE_ENV` - `production` on the host

## Running locally

```
npm install
node server.js
```

The API listens on `PORT` (8000 by default) and serves everything under `/api/v1`.

## Deploying

The `api/index.js` file is the serverless entry used on Vercel. It builds the
Express app, keeps one MongoDB connection across warm invocations, and reports a
clear error if `DB_URI` is missing. `vercel.json` sends every path to it.

`package.json` pins Node 22: the JWT dependency chain does not load on Node 26.

## Demo data

`node seed.js` fills an empty database with fictional demo data: one admin, two
managers, two employees, plus tasks, attendance logs, notes, wallet rows and
notifications. It refuses to run on a database that already has users unless
`FORCE=1` is set.

Demo logins:

| user | password | role |
| --- | --- | --- |
| admin | Admin@1234 | admin |
| manager1 | Manager@1234 | manager |
| employee1 | Employee@1234 | employee |

## Endpoints

`/api/v1/auth`, `/users`, `/tasks`, `/employeeLog`, `/note`, `/agenda`,
`/notification`, `/wallet`, `/message`, `/files`, `/attachment`,
`/publicnNotes`, `/employeeLastJob`, and `/health`.
