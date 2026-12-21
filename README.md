# NetPulse

Real-time API & uptime monitoring platform built with Node.js, Express, PostgreSQL (Neon), WebSockets (ws), and React + Vite.

## Features
- JWT authentication with one-click demo login (demo@netpulse.dev)
- Monitor CRUD (GET/POST/DELETE /api/monitors) with pre-seeded targets (GitHub API, Portfolio Site, SkillKwiz Live)
- Background worker checking endpoints, TLS/latency, and incident lifecycle (/api/incidents)
- Live dashboard updates over WebSockets (/ws) with KPI summary cards

## Tech Stack
- Backend: Node.js, Express, ws, pg (PostgreSQL with ?sslmode=require), JWT
- Frontend: React, Vite, Axios

## Quick Start
1. Backend
   cd backend
   cp .env.example .env
   npm install
   npm run seed
   node src/server.js

2. Frontend
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
