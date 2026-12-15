# BlueDesk Mini CRM

A full-stack client lead management system built with HTML, CSS, vanilla JavaScript, Node.js, Express and MongoDB Atlas.

## Features

- Admin login with bcrypt password hashing and JWT authentication
- Dashboard statistics and recent leads
- Create, read, update and delete leads
- Search by client, company, email, phone or service
- Filter by lead status and priority
- Lead status: New, Contacted, Qualified, Converted, Lost
- Priority: Low, Medium, High
- Notes and follow-up tasks for each lead
- Public website contact endpoint that creates a CRM lead
- Responsive layout and light/dark theme

## Requirements

- Node.js 18 or newer
- npm
- MongoDB Atlas account or a reachable MongoDB instance

## Setup

1. Extract the ZIP and open the `BlueDesk_Mini_CRM` folder in VS Code.
2. Open a terminal in the project folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env`.

   Windows Command Prompt:

   ```bat
   copy .env.example .env
   ```

   PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Open `.env` and set:
   - `MONGODB_URI`: your MongoDB connection string
   - `JWT_SECRET`: a long random secret
   - `ADMIN_EMAIL`: admin login email
   - `ADMIN_PASSWORD`: initial admin password
   - `ADMIN_NAME`: name shown in the app

6. In MongoDB Atlas, create a database user, allow your development IP in Network Access, and copy the connection string. Replace the username and password placeholders in `MONGODB_URI`. Do not share or commit `.env`.

7. Start the server:

   ```bash
   npm run dev
   ```

   Or:

   ```bash
   npm start
   ```

8. Open `http://localhost:5000`.

## First login

Use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values you placed in `.env`. On first successful database startup, the app creates the initial admin account if it does not already exist.

Changing `ADMIN_PASSWORD` after the admin account has been created does not automatically change the stored password. For a production system, implement a password reset/change workflow.

## Contact form API

A public endpoint is available for a separate website contact form:

`POST /api/contact`

Example JSON:

```json
{
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "phone": "+91 9876543210",
  "service": "Website development",
  "message": "I would like to discuss a new website."
}
```

This endpoint creates a lead with source `Website contact form`.

## Main API routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Admin login |
| GET | `/api/auth/me` | Verify current session |
| GET | `/api/dashboard` | Dashboard stats |
| GET | `/api/leads` | List/search/filter leads |
| POST | `/api/leads` | Create lead |
| PUT | `/api/leads/:id` | Update lead |
| DELETE | `/api/leads/:id` | Delete lead |
| POST | `/api/leads/:id/notes` | Add note |
| POST | `/api/leads/:id/followups` | Add follow-up |
| PATCH | `/api/leads/:id/followups/:followupId` | Complete/uncomplete follow-up |
| POST | `/api/contact` | Public contact form submission |

All `/api` routes are protected by JWT except `/api/auth/login` and `/api/contact`.

## Before production

This is a starter project intended for learning and demonstration. Before public production deployment, add rate limiting, stricter validation, secure cookie-based token storage or an equivalent hardened session strategy, CORS policy if the frontend is hosted separately, request logging, backups, monitoring, and a password reset flow. Restrict the public contact endpoint with spam protection and validation.
