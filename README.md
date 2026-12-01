# SocialFlow — Multi-Tenant SaaS Social Media Content Planner

**SocialFlow** is a full-stack, multi-tenant SaaS platform built for marketing agencies to plan, import, assign, review, and schedule social media content across multiple clients and teams, complete with a dedicated Client Portal.

---

## Key Features

- **Multi-Tenant Roles & Portals**
  - **Agency Admin**: Full workspace control — clients, team management, HTML content calendar imports, work monitoring, approvals, reports, and publishing.
  - **Team Member (Employee Workspace)**: View assigned companies, content plans, tasks, deadlines, shot lists, captions, and submit completed media/work for Admin review.
  - **Client Portal**: Dedicated portal (`/client-dashboard`, `/client-posts`, `/client-calendar`, `/client-approvals`) for clients to review, comment, approve, or request revisions.
- **HTML Content Calendar Import & Auto-Assignment**
  - Upload `.html` / `.htm` content calendars (tables, cards, or embedded data calendars) directly from **Content Plans**, **Content Calendar**, or **Create Content Plan**.
  - Safely parses campaign metadata, weekly themes, content pillars, dates, shot lists, on-screen text, captions, hashtags, and CTAs without executing JavaScript.
  - Automatically assigns imported tasks to the client's assigned employees (`Client.assignedMembers`) and notifies them in real time.
- **Admin Work Monitoring & Activity History**
  - Track pending, in-progress, submitted, changes-requested, approved, and overdue tasks by employee or company, with full `WorkActivity` audit logs.
- **Interactive Content Calendar & Media Library**
  - Month/Week/Day/List views with drag-and-drop rescheduling, inline Work Stage updates, Cloudinary/local media uploads, and automated publish scheduling.
- **Real-Time Notifications**
  - Powered by Socket.io (`user:<id>` and `agency:<id>` rooms) for assignments, submissions, reviews, and approvals.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Shadcn UI, Zustand, TanStack React Query, Axios, Recharts, `react-big-calendar`, `socket.io-client`
- **Backend**: Node.js, Express 5, MongoDB & Mongoose, JWT + Cookies, `bcryptjs`, Helmet, Multer, Cloudinary, Nodemailer, Socket.io

---

## Project Structure

```text
socialflow/
├── backend/          # Express 5 + MongoDB API, HTML parser, scheduler, Socket.io
├── frontend/         # Next.js 16 + TypeScript App Router UI
├── DOCS.md           # Detailed API, model, and architecture documentation
└── package.json      # Root monorepo scripts
```

---

## Getting Started

1. **Install dependencies** (from `socialflow/`):
   ```bash
   npm run install:all
   ```

2. **Configure environment variables**:
   - Copy `backend/.env.example` to `backend/.env` and fill in your MongoDB URI, JWT secret, Cloudinary/SMTP credentials, and `CLIENT_URL=http://localhost:3000`.
   - Copy `frontend/.env.example` to `frontend/.env.local` and set `NEXT_PUBLIC_API_URL=http://localhost:5000/api`.

3. **Run in development**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:5000/api`

---

## Documentation

For full API endpoints, Mongoose schemas, and role permissions, see [DOCS.md](./DOCS.md).
