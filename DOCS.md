# SocialFlow — Complete Platform Documentation

**SocialFlow** is a multi-tenant SaaS **Social Media Content Planner & Agency Workflow Platform** built for marketing agencies, their internal teams (Super Admins, Admins, Managers, Editors/Designers), and their clients.

---

## 1. Tech Stack

### Root Monorepo (`socialflow/package.json`)
- **Workspace Runner**: `concurrently` (runs backend and frontend together via `npm run dev`)

### Backend (`socialflow/backend`)
- **Runtime & Framework**: Node.js + Express v5 (`express`)
- **Database**: MongoDB with Mongoose (`mongoose` v9)
- **Authentication & Security**: JWT (`jsonwebtoken`), HTTP-only cookies (`cookie-parser`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`
- **Validation**: `express-validator`
- **HTML & AI Calendar Parsing**: `cheerio` (DOM/table/card extraction), `acorn` (safe JS AST extraction without code execution), Gemini / OpenAI REST fallback (`aiCalendarExtractor.js`)
- **Real-time**: Socket.IO (`socket.io`) with JWT-authenticated rooms (`user:<userId>`, `agency:<agencyId>`)
- **Media Storage**: Multer + Cloudinary (`cloudinary`) with local `/uploads` static fallback
- **Email**: Nodemailer (`nodemailer`)
- **Background Jobs**: `publishScheduler.js` (60-second interval scheduler)
- **Testing**: Node.js built-in test runner (`node --test tests/*.test.js`)

### Frontend (`socialflow/frontend`)
- **Framework**: Next.js 16.4 (App Router, Turbopack, Cache Components) + React 19 + TypeScript
- **Styling & UI**: Tailwind CSS v4, Shadcn UI (`@base-ui/react`, `lucide-react`, `tw-animate-css`)
- **State & Data Fetching**: Zustand (`authStore.ts`), TanStack React Query (`@tanstack/react-query`), Axios (`lib/axios.ts`)
- **Forms & Validation**: React Hook Form + Zod (`@hookform/resolvers`)
- **Calendar, Charts & Real-time**: `react-big-calendar` (`date-fns` / `moment`), `recharts`, `react-dropzone`, `react-hot-toast`, `socket.io-client`

---

## 2. Project Structure

```text
socialflow/
├── package.json                     # Root scripts (dev, start, build:frontend, install:all)
├── DOCS.md                          # Complete platform documentation
├── USER_PERSONAS.md                 # User persona reference
├── backend/
│   ├── package.json                 # Backend scripts (start, dev, test)
│   ├── tests/                       # Regression tests (htmlCalendarImport.test.js)
│   └── src/
│       ├── app.js                   # Express app, Helmet, CORS, rate limiting, route mounting
│       ├── server.js                # HTTP server, Socket.IO init, DB connect, scheduler start
│       ├── config/                  # db.js, cloudinary.js, multer.js
│       ├── constants/               # roles.js (ROLES, ADMIN_ROLES, MANAGEMENT_ROLES, WORKER_ROLES, AGENCY_ROLES)
│       ├── models/                  # 13 Mongoose schemas
│       ├── routes/                  # 15 REST API route modules
│       ├── controllers/             # Request controllers
│       ├── services/                # Business logic, HTML parser, AI extractor, notifications
│       ├── middleware/              # auth.js, agencyAccess.js, validate.js, errorHandler.js
│       ├── validators/              # authValidators.js, clientValidators.js, postValidators.js
│       ├── jobs/                    # publishScheduler.js
│       ├── sockets/                 # socket.js
│       ├── scripts/                 # seedSheetData.js, migrateRoles.js
│       └── utils/                   # ApiError, apiFeatures, catchAsync, sendEmail, sendToken
└── frontend/
    ├── next.config.ts               # Cache Components, Partial Prefetching, Turbopack CSS loader
    └── src/
        ├── middleware.ts            # Cookie token guard for protected dashboard & client routes
        ├── app/
        │   ├── page.tsx             # Landing / redirect entrypoint
        │   ├── (auth)/              # /login, /register, /forgot-password, /reset-password
        │   ├── (dashboard)/         # Agency & Team Portal
        │   └── (client)/            # Client Portal
        ├── components/              # Feature & UI components (calendar, clients, dashboard, imports, layout, media, monitoring, posts, team, ui, workspace)
        ├── hooks/                   # useSocketNotifications.ts
        ├── lib/                     # axios.ts, providers.tsx, utils.ts
        ├── services/                # api.ts (typed API clients)
        ├── store/                   # authStore.ts
        ├── types/                   # index.ts
        └── utils/                   # cn.ts, constants.ts, permissions.ts, timerHelpers.ts
```

---

## 3. Multi-Tenancy, User Roles & Permissions Matrix

Every agency resource is strictly scoped by `agencyId` (enforced by `protect` + `ensureAgencyAccess`).

| Role (`User.role`) | Label | Access & Capabilities |
| :--- | :--- | :--- |
| `super_admin` | Super Admin | Full agency ownership: edit agency workspace, manage/promote/demote admins & team, invite team/clients, full client & post CRUD, permanent delete, monitoring, reports, platforms. |
| `agency_admin` | Admin | Agency-wide management: invite team (`manager`, `editor_designer`) & clients, manage clients & social accounts, view/manage all posts, HTML import, monitoring, reports, permanent delete. Cannot edit agency workspace or demote/modify `super_admin` / other `agency_admin` owners. |
| `manager` | Manager (SMM / SME) | Scoped to **assigned clients** (`Client.assignedMembers`): view assigned clients, create/edit/soft-delete/restore/assign posts for assigned clients & their assigned team members, import HTML calendars for assigned clients, Day-Wise Manager Workspace (`/workspace`), Work Monitoring (`/monitoring`), Reports (`/reports`). Cannot access `/team`, `/platforms`, client CRUD, or permanent delete. |
| `editor_designer` *(legacy alias: `team_member`)* | Editor / Designer | Scoped to **assigned clients & assigned tasks**: view Dashboard, Day-Wise Employee My Works (`/workspace`) with self-service `Status` updates (`Pending`, `In Progress`, `Complete`), Content Plans & Calendar (`/posts`), and personal profile/password in Settings (`/settings`). |
| `client` | Client | Dedicated Client Portal (`(client)`): view their own posts (`/client-posts`), calendar (`/client-calendar`), dashboard (`/client-dashboard`), comment on posts, and approve / reject / request revisions (`/client-approvals`). |

---

## 4. Database Models (`backend/src/models/`)

1. **`Agency`** — Agency workspace profile, branding, subscription status, and settings.
2. **`User`** — Multi-role accounts (`super_admin`, `agency_admin`, `manager`, `editor_designer`, `team_member`, `client`), `status` (`active`, `inactive`, `invited`), `profession`, password hashing, and reset tokens.
3. **`Client`** — Client brands managed by an agency, including `assignedMembers`, `videoEditor`, `designer` role hints, `socialPlatforms`, and `status`.
4. **`SocialAccount`** — Connected social media accounts per client/agency.
5. **`Post`** — Core content plan & task entity:
   - **Platforms (`platforms`)**: `instagram`, `facebook`, `linkedin`, `twitter`, `pinterest`, `youtube`, `other`
   - **Post Types (`postType`)**: `image`, `video`, `carousel`, `story`, `reel`, `text`
   - **Content Fields**: `title`, `description`, `category`, `contentPillar` (Content Goal), `contentPillarSubtype` (Target Audience), `contentFormat`, `contentCopy`, `captions`, `hashtags`, `shotList`, `onScreenText`, `cta`, `weekLabel`, `stage`, `liveUrl`, `notes`, `media`
   - **Scheduling**: `scheduledDate`, `scheduledEndDate`, `goLiveDate`, `scheduledTime`, `deadline`, `publishedAt`
   - **Statuses**:
     - `status`: `idea`, `planned`, `draft`, `scheduled`, `published`, `cancelled`, `pending_approval`, `approved`, `rejected`, `revision_requested`, `publishing`, `failed`
     - `approvalStatus`: `pending`, `approved`, `rejected`, `revision_requested`
     - `workStatus`: `pending`, `in_progress`, `submitted`, `approved`, `changes_requested`, `rejected`
   - **Work Tracking & Soft Delete**: `assignedTo`, `importBatchId`, `workNotes`, `workSessions`, `totalWorkSeconds`, `lastActivityAt`, `isDeleted`, `deletedAt`, `deletedBy`, `activityLog`
6. **`ContentImportBatch`** — Metadata for each HTML import (`fileName`, `fileHash`, `brandName`, `campaignName`, `dateRange`, `strategyGoals`, `contentMix`, `weeklyThemes`, `contentPillars`, `keyDates`, `postingFrequency`, `totalPosts`).
7. **`ImportMappingProfile`** — Reusable per-agency field mapping profiles keyed by `structureSignature` (SHA-256 of extraction strategy + normalized raw keys).
8. **`WorkActivity`** — Chronological audit log of task imports, assignments, status updates, and reviews.
9. **`Approval`** — Client approval decisions & feedback history.
10. **`Comment`** — Threaded/post-level collaboration comments.
11. **`Media`** — Uploaded assets (images/videos via Cloudinary or local `/uploads`).
12. **`Notification`** — Real-time & persisted in-app notifications.
13. **`PublishingLog`** — Publish simulation, scheduling, and retry logs.

---

## 5. Backend REST API (`backend/src/routes/`)

Base prefix: `/api` (Rate limited: `1000` req / 15 min in production, `5000` in dev; health check at `GET /api/health`).

- **Auth (`/api/auth`)**: `POST /register`, `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `GET /me`, `PUT /profile`, `PUT /password`, `POST /invite-team` (`ADMIN_ROLES`), `POST /invite-client` (`ADMIN_ROLES`)
- **Agency & Team (`/api/agency`, `/api/team`)**: `GET /api/agency`, `PUT /api/agency`, `GET /api/team`, `PATCH /api/team/:id`, `DELETE /api/team/:id`
- **Clients & Social Accounts (`/api/clients`, `/api/social-accounts`)**: Full client CRUD (`ADMIN_ROLES` for create/update/delete; `MANAGEMENT_ROLES` for scoped read), social account CRUD
- **Posts & Comments (`/api/posts`, `/api/posts/:postId/comments`)**:
  - `GET /api/posts`, `POST /api/posts`, `GET /api/posts/:id`, `PUT /api/posts/:id`, `DELETE /api/posts/:id`
  - `PATCH /api/posts/:id/status`, `POST /api/posts/:id/submit-approval`
  - `POST /api/posts/bulk-delete`, `POST /api/posts/restore`, `POST /api/posts/permanent-delete` (`ADMIN_ROLES`), `POST /api/posts/bulk-reassign`
  - `GET /api/posts/:postId/comments`, `POST /api/posts/:postId/comments`
- **Calendar (`/api/calendar`)**: `GET /api/calendar/events`, `PATCH /api/calendar/:postId/reschedule`
- **HTML Imports (`/api/imports`)**:
  - `POST /api/imports/parse` (`.html`/`.htm` up to 5MB in memory; returns preview, auto-mappings, matched profile, duplicate check, employee suggestions)
  - `POST /api/imports/confirm` (creates `ContentImportBatch`, `Post` docs with `status: 'planned'`, `WorkActivity` entries, notifications, and optional `ImportMappingProfile`)
  - `GET /api/imports/batches`, `GET /api/imports/profiles`, `DELETE /api/imports/profiles/:id`
- **Work & Monitoring (`/api/work`)**:
  - `GET /api/work/my-tasks` (role-aware: Manager Day-Wise Planner or Employee Day-Wise Workspace with `startDate`/`endDate` filtering matching `deadline` or `scheduledDate`)
  - `PATCH /api/work/tasks/:postId/status` (employees can update `pending`, `in_progress`, `approved` / Complete; managers scoped to assigned clients)
  - `POST /api/work/tasks/:postId/submit`, `GET /api/work/tasks/:postId/history`
  - `GET /api/work/monitoring`, `POST /api/work/tasks/:postId/review`, `PATCH /api/work/tasks/:postId/assign`, `GET /api/work/employees/:employeeId/history`
- **Approvals (`/api/approvals`)**: `GET /`, `POST /:postId/approve`, `POST /:postId/reject`, `POST /:postId/request-revision`
- **Media (`/api/media`)**: `POST /upload`, `GET /`, `DELETE /:id`
- **Publishing (`/api/publishing`)**: `GET /`, `POST /:postId/publish`, `POST /:postId/schedule`, `POST /:postId/retry`
- **Notifications (`/api/notifications`)**: `GET /`, `PATCH /read-all`, `PATCH /:id/read`
- **Reports (`/api/reports`)**: `GET /overview`, `GET /clients`, `GET /platforms`

---

## 6. Adaptive HTML Content Calendar Import System

Implemented in [`htmlCalendarParser.js`](file:///D:/SaaS/socialflow/backend/src/services/htmlCalendarParser.js), [`aiCalendarExtractor.js`](file:///D:/SaaS/socialflow/backend/src/services/aiCalendarExtractor.js), [`importService.js`](file:///D:/SaaS/socialflow/backend/src/services/importService.js), and [`ImportHtmlDialog.tsx`](file:///D:/SaaS/socialflow/frontend/src/components/imports/ImportHtmlDialog.tsx):

1. **Multi-Strategy Extraction Waterfall:**
   - **Strategy A (`static_table` / `static_cards`)**: Cheerio extracts calendar tables (rejecting unrelated comparison/summary/KPI tables) and structured/key-value cards (`.schedule-card`, `.cal-row`, `[data-cal-item]`, `<article>`), preserving `Week N` headings and rich fields (`caption`, `description`, `platforms`, `cta`, `hashtags`, `shotList`, `onScreenText`, `notes`).
   - **Strategy B (`script_ast`)**: Acorn parses `<script>` blocks into an AST without executing any JavaScript, resolving object arrays, week-grouped arrays, and positional tuples.
   - **Strategy C (`ai_fallback`)**: Section-aware chunking (`prepareAiChunks`) preserves DOM sections and inline scripts across multi-chunk calls to Gemini (`GEMINI_API_KEY` / `Gemini_API_Key`, with `gemini-2.5-flash` -> `gemini-2.0-flash` fallback) or OpenAI (`OPENAI_API_KEY`), with partial JSON recovery (`recoverPartialPostsFromJson`) and cross-chunk deduplication (`mergeAndDeduplicateRecords`).
2. **Validation & Canonical Mapping:**
   - `validateExtractedCalendar` verifies core post fields before accepting a strategy.
   - Maps to canonical `Post.js` fields (`title`, `scheduledDate`, `scheduledEndDate`, `contentFormat`, `postType`, `platforms`, `contentPillar`, `contentPillarSubtype`, `caption`, `description`, `shotList`, `onScreenText`, `cta`, `weekLabel`, `stage`, `notes`, `hashtags`).
   - Interactive preview in `ImportHtmlDialog.tsx` displays all fields (including `End Date` and `Caption / Copy`), highlights `Needs Review` badges for missing `title` / `scheduledDate`, supports month-shifting, field remapping, and reusable `ImportMappingProfile` saving.

---

## 7. Frontend Pages & Key Workflows

### Auth Pages (`(auth)`)
- `/login`, `/register`, `/forgot-password`, `/reset-password`

### Agency & Team Portal (`(dashboard)`)
- **`/dashboard`**: Executive KPIs (`StatCard`), `ContentCharts`, `UpcomingPosts`, `PendingApprovals`, `ClientPerformance`, `Employee Work Overview`, `Client-Wise Overview`, and `PostsDateFilter` (Today, Yesterday, Tomorrow, This Week, This Month, Custom Date, Custom Month & Year, Custom Range, Current & Upcoming, All).
- **`/workspace` (`My Works — Day-Wise Work Planner`)**:
  - **Manager View (`ManagerWorkspaceView`)**: Day-wise planner grouped by assigned clients with `PostsDateFilter`, 5 KPI cards (`Scheduled`, `Pending`, `In Progress`, `Completed`, `Overdue`), task table, and direct `Status` dropdown (`Pending`, `In Progress`, `Complete`).
  - **Employee View (`EmployeeWorkspaceView`)**: Matching day-wise planner grouped by assigned clients with `PostsDateFilter`, 5 KPI cards, clickable company pills, and direct `Status` dropdown (`Pending`, `In Progress`, `Complete`).
- **`/posts` (`Content Plans`)**:
  - Integrated **`Plans`** | **`Calendar`** view toggle (`ContentCalendar` embedded directly inside Content Plans).
  - Client-wise & Week-wise chronology grouping (click-to-expand, no hover autoclick), bulk delete/restore/permanent-delete, bulk reassign, `Import HTML`, and `New Content Plan` (`/posts/new`, `/posts/[id]`).
  - Trash view accessible via **Settings → Trash** (`/posts?view=trash`).
- **`/monitoring`**: Management work monitoring, employee progress, company progress, and activity history.
- **`/clients` & `/clients/[id]`**: Client management, platform setup (`SocialAccountDialog`), and team member assignment.
- **`/media`**, **`/platforms`**, **`/approvals`**, **`/publishing`**, **`/reports`**, **`/team`**, **`/settings`** (Profile, Agency Workspace, and **Trash** shortcut).

### Client Portal (`(client)`)
- `/client-dashboard`, `/client-posts`, `/client-posts/[id]`, `/client-calendar`, `/client-approvals`

---

## 8. Local Setup, Scripts & Testing

1. **Install dependencies** (from `socialflow/`):
   ```bash
   npm run install:all
   ```
2. **Environment variables**:
   - `backend/.env` (from `backend/.env.example`): `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `CLOUDINARY_*`, `SMTP_*`, `GEMINI_API_KEY` (or `OPENAI_API_KEY`).
   - `frontend/.env.local` (from `frontend/.env.example`): `NEXT_PUBLIC_API_URL`.
3. **Run development servers** (from `socialflow/`):
   ```bash
   npm run dev
   ```
4. **Run tests & production checks**:
   - Backend HTML Import tests: `npm --prefix backend test`
   - Frontend type check: `npx --prefix frontend tsc --noEmit`
   - Frontend production build: `npm --prefix frontend run build`
