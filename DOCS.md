# SocialFlow — Project Documentation

**SocialFlow** is a multi-tenant SaaS **Social Media Content Planner** built for marketing agencies, their internal teams, and their clients.

---

## 1. Tech Stack

### Root Monorepo (`package.json`)
- **Workspace Runner**: `concurrently` (runs backend and frontend together via `npm run dev`)

### Backend (`socialflow/backend`)
- **Runtime & Framework**: Node.js + Express (`express` v5)
- **Database**: MongoDB with Mongoose (`mongoose`)
- **Authentication & Security**: JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`
- **Validation**: `express-validator`
- **Real-time**: Socket.io (`socket.io`) with JWT-authenticated rooms (`user:<userId>`, `agency:<agencyId>`)
- **Media Storage**: Multer + Cloudinary (`cloudinary`) with local `/uploads` fallback when Cloudinary is not configured
- **Email**: Nodemailer (`nodemailer`)
- **Background Jobs**: Interval-based publish scheduler (`publishScheduler.js`) running every 60 seconds

### Frontend (`socialflow/frontend`)
- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript
- **Styling & UI**: Tailwind CSS v4, Shadcn UI (`@base-ui/react`, `lucide-react`, `tw-animate-css`)
- **State & Data Fetching**: Zustand (`authStore.ts`), TanStack React Query (`@tanstack/react-query`), Axios
- **Forms & Validation**: React Hook Form + Zod
- **Calendar, Charts & Real-time**: `react-big-calendar` (`date-fns` / `moment`), `recharts`, `react-dropzone`, `react-hot-toast`, `socket.io-client`

---

## 2. Project Structure

```text
socialflow/
├── package.json                 # Root scripts (dev, install:all, build:frontend)
├── backend/
│   └── src/
│       ├── app.js               # Express app, security middleware, route mounting
│       ├── server.js            # HTTP server, Socket.io init, DB connect, scheduler start
│       ├── config/              # db.js, cloudinary.js, multer.js
│       ├── models/              # 10 Mongoose schemas
│       ├── routes/              # 13 REST API route modules
│       ├── controllers/         # 13 request controllers
│       ├── services/            # 13 business logic services
│       ├── middleware/          # auth.js, agencyAccess.js, validate.js, errorHandler.js
│       ├── validators/          # authValidators.js, clientValidators.js, postValidators.js
│       ├── jobs/                # publishScheduler.js
│       ├── sockets/             # socket.js
│       ├── scripts/             # seedSheetData.js
│       └── utils/               # ApiError, apiFeatures, catchAsync, sendEmail, sendToken
└── frontend/
    └── src/
        ├── app/
        │   ├── (auth)/          # Login, Register, Forgot Password, Reset Password
        │   ├── (dashboard)/     # Agency & Team Portal
        │   └── (client)/        # Client Portal
        ├── components/          # Feature & UI components
        ├── hooks/               # useSocketNotifications.ts
        ├── lib/                 # axios.ts, providers.tsx, utils.ts
        ├── services/            # api.ts
        ├── store/               # authStore.ts
        ├── types/               # index.ts
        └── utils/               # cn.ts, constants.ts
```

---

## 3. User Roles & Multi-Tenancy

Every resource is scoped by `agencyId` (enforced via `protect` and `ensureAgencyAccess` middleware).

| Role | Access Scope |
| :--- | :--- |
| `agency_admin` | Full agency access: manage agency settings, invite team/clients, manage clients, posts, calendar, media, publishing, reports, social accounts, and team members. |
| `team_member` | Agency workspace access: view clients, create/edit/delete/schedule posts, manage calendar, upload/delete media, view reports, manage social accounts & publishing logs. |
| `client` | Dedicated Client Portal (`(client)`): view their posts & calendar, comment on posts, and approve / reject / request revisions (`approvalRoutes.js`). |

---

## 4. Database Models (`backend/src/models/`)

1. **`Agency`** — Agency workspace profile & settings
2. **`User`** — Accounts with `role` (`agency_admin`, `team_member`, `client`), `status` (`active`, `inactive`, `invited`), `profession`, `currentWork`, `assignedWork`, password hashing & reset tokens
3. **`Client`** — Client brands managed by an agency
4. **`SocialAccount`** — Connected social media accounts per client/agency
5. **`Post`** — Core content entity supporting:
   - **Platforms**: `instagram`, `facebook`, `linkedin`, `twitter`, `pinterest`, `youtube`
   - **Post Types**: `image`, `video`, `carousel`, `story`, `reel`, `text`
   - **Content Metadata**: `title`, `description`, `category`, `contentPillar`, `contentPillarSubtype`, `contentFormat`, `contentCopy`, `deptLead`, `stage`, `liveUrl`, `notes`, `captions`, `hashtags`, `media`
   - **Scheduling**: `scheduledDate`, `scheduledEndDate`, `goLiveDate`, `scheduledTime`, `publishedAt`
   - **Statuses**: `idea`, `planned`, `draft`, `scheduled`, `published`, `cancelled`, `pending_approval`, `approved`, `rejected`, `revision_requested`, `publishing`, `failed`
   - **Approval Status**: `pending`, `approved`, `rejected`, `revision_requested`
6. **`Approval`** — Client approval history & feedback
7. **`Comment`** — Threaded/post-level collaboration comments
8. **`Media`** — Uploaded assets (images/videos)
9. **`Notification`** — In-app notifications
10. **`PublishingLog`** — Publish simulation, scheduling, and retry logs

---

## 5. Backend REST API Endpoints (`backend/src/routes/`)

Base URL prefix: `/api` (Rate limited to 100 requests / 15 mins per IP; health check at `GET /api/health`).

### Authentication (`/api/auth`)
- `POST /register` — Register agency & admin
- `POST /login` — Login & issue JWT cookie/token
- `POST /forgot-password` & `POST /reset-password` — Password recovery
- `POST /logout` — Logout (protected)
- `GET /me` — Get current user (protected)
- `PUT /profile` & `PUT /password` — Profile & password updates (protected)
- `POST /invite-team` & `POST /invite-client` — Invite team members/clients (`agency_admin` only)

### Agency & Team (`/api/agency`, `/api/team`)
- `GET /api/agency`, `PUT /api/agency` (`agency_admin` for update)
- `GET /api/team` — List team members
- `PATCH /api/team/:id`, `DELETE /api/team/:id` — Update or deactivate team member

### Clients & Social Accounts (`/api/clients`, `/api/social-accounts`)
- `GET /api/clients`, `POST /api/clients` (`agency_admin` for create)
- `GET /api/clients/:id`, `PUT /api/clients/:id`, `DELETE /api/clients/:id` (`agency_admin` for update/delete)
- `GET /api/social-accounts`, `POST /api/social-accounts`
- `PUT /api/social-accounts/:id`, `DELETE /api/social-accounts/:id`

### Posts, Comments & Calendar (`/api/posts`, `/api/calendar`)
- `GET /api/posts`, `POST /api/posts`
- `GET /api/posts/:id`, `PUT /api/posts/:id`, `DELETE /api/posts/:id`
- `PATCH /api/posts/:id/status` — Update post status
- `POST /api/posts/:id/submit-approval` — Submit post for client approval
- `GET /api/posts/:postId/comments`, `POST /api/posts/:postId/comments` — Post comments
- `GET /api/calendar/events` — Fetch calendar events
- `PATCH /api/calendar/:postId/reschedule` — Reschedule post date/time

### Approvals (`/api/approvals`)
- `GET /api/approvals` — List approvals
- `POST /api/approvals/:postId/approve` (`client` only)
- `POST /api/approvals/:postId/reject` (`client` only)
- `POST /api/approvals/:postId/request-revision` (`client` only)

### Media Library (`/api/media`)
- `POST /api/media/upload` — Single file upload via Multer (Cloudinary or local `/uploads`)
- `GET /api/media` — List media assets
- `DELETE /api/media/:id` — Delete media asset

### Publishing, Notifications & Reports (`/api/publishing`, `/api/notifications`, `/api/reports`)
- `GET /api/publishing` — View publishing logs
- `POST /api/publishing/:postId/publish` — Simulate immediate publish
- `POST /api/publishing/:postId/schedule` — Schedule post
- `POST /api/publishing/:postId/retry` — Retry failed publish
- `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`
- `GET /api/reports/overview`, `GET /api/reports/clients`, `GET /api/reports/platforms`

---

## 6. Frontend Pages & Features (`frontend/src/app/`)

### Auth Pages (`(auth)`)
- `/login`, `/register`, `/forgot-password`, `/reset-password`

### Agency / Team Dashboard (`(dashboard)`)
- `/dashboard` — Overview stats (`StatCard`), `ContentCharts`, `UpcomingPosts`, `PendingApprovals`, `ClientPerformance`, `QuickActions`
- `/clients` & `/clients/[id]` — Client management, `ClientFormDialog`, `InviteClientDialog`, `SocialAccountDialog`
- `/posts`, `/posts/new`, `/posts/[id]` — Post listing, creation/editing (`PostForm`, `CaptionEditor`, `SocialPreview`, `MediaPickerDialog`)
- `/calendar` — Interactive `ContentCalendar` with drag/reschedule support
- `/approvals` — Approval tracking view
- `/media` — Media library management
- `/platforms` — Connected social platforms overview
- `/publishing` — Publishing queue & logs
- `/reports` — Analytics & client/platform reports
- `/team` — Team member management & `InviteTeamDialog`
- `/settings` — Agency & profile settings

### Client Portal (`(client)`)
- `/client-dashboard` — Client overview
- `/client-posts` & `/client-posts/[id]` — View posts & collaborate
- `/client-calendar` — Client content calendar
- `/client-approvals` — Approve, reject, or request revisions on posts

---

## 7. Running the Project Locally

1. Install dependencies from `socialflow/`:
   ```bash
   npm run install:all
   ```
2. Configure environment variables in `backend/.env` (see `backend/.env.example`) and `frontend/.env.local` (see `frontend/.env.example`).
3. Start both backend and frontend in development mode:
   ```bash
   npm run dev
   ```
