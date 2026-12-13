# Smart College Bus Tracking System

Real-time college bus tracking with four roles (Student, Driver, Admin, Transport Manager).
B.Tech CSE major project.

## Tech stack
- Frontend: React (Vite), Tailwind CSS 3, React Router, Axios, Leaflet + react-leaflet (OpenStreetMap), Socket.IO client, Lucide icons
- Backend: Node.js, Express, PostgreSQL, Prisma 6, Socket.IO, JWT, bcrypt, express-validator, helmet, express-rate-limit

## Architecture
Browser (React) <-> REST /api (JWT) + WebSocket (JWT in handshake) <-> Express + Socket.IO <-> Prisma <-> PostgreSQL

Live flow: the driver starts a trip (REST) -> the browser sends `location:update` over the socket
(`watchPosition` for real GPS, or the simulator) -> the server checks role, bus and active trip ->
saves a `BusLocation` -> runs geofence, overspeed, deviation and ETA checks -> broadcasts `bus:location`
to room `bus:{id}` (students of that bus) and `admin:all` (admin and manager).

Socket rooms are decided on the server from the database: `user:{id}`, `bus:{id}`, `admin:all`.

## Requirements
- Node.js 22 LTS, PostgreSQL 16, Git

## Setup (Windows PowerShell)
Use `npm.cmd` / `npx.cmd` if PowerShell blocks `npm`.

1. Create the database: `CREATE DATABASE bus_tracking;`
2. Backend:
   ```
   cd backend
   copy .env.example .env      (then edit DATABASE_URL and JWT_SECRET)
   npm.cmd install
   npx.cmd prisma migrate deploy
   npx.cmd prisma db seed
   npm.cmd run dev
   ```
   Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
3. Frontend (new terminal):
   ```
   cd frontend
   copy .env.example .env
   npm.cmd install
   npm.cmd run dev
   ```
4. Open http://localhost:5173 (the backend CORS setting allows this origin).

## Demo accounts (created by the seed)
| Role | Email | Password |
|---|---|---|
| Admin | admin@college.edu | Admin@123 |
| Manager | manager@college.edu | Manager@123 |
| Driver | driver1@college.edu | Driver@123 |
| Student | student1@college.edu | Student@123 |

## Tests
With the backend running, inside `backend`:
```
node scripts/socketTest.js
node scripts/reportsTest.js
```

## Implemented vs estimated vs simulated
| Feature | Status |
|---|---|
| Live GPS (`watchPosition`) over Socket.IO, saved to PostgreSQL | Implemented |
| GPS simulation mode | Simulated: labelled "Simulated" everywhere, stored with `source = SIMULATED`; the server sets the source from the trip, not the client |
| Distance and ETA | Estimated: distance along the route line between stops, divided by the bus's recent average speed |
| Route deviation | Implemented: distance from the route line (400 m, 3 consecutive updates) |
| Overspeed (60 km/h), geofence, SOS | Implemented |
| Duplicate-free notifications | Implemented: unique (trip, user, stop, type) rule |
| GPS signal monitoring | Implemented: STALE after 30 s without updates |
| Delayed buses | Estimated: projected arrival vs scheduled offset |
| Reports | Implemented; simulated distance is reported separately |

## Known limitations
- The route is straight segments between stops, not road geometry. Real roads need more waypoints or a larger deviation threshold.
- Live trip state is kept in server memory. After a restart, the snapshot falls back to the last saved location until the next update.
- Browser GPS depends on the device; HTTPS is required for geolocation on non-localhost hosts.
- One backend instance only; scaling out needs a Socket.IO adapter (for example Redis).