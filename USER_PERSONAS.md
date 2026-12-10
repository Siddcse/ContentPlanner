# SocialFlow — User Personas & Features (Quick Summary)

**SocialFlow** is a multi-tenant Agency Social Media Content Planner (`agencyId` isolated) with **5 active roles**:

| Role | Portal | Access Summary |
| :--- | :--- | :--- |
| **Super Admin** (`super_admin`) | Agency Dashboard | Full agency owner control: workspace settings, Admin/Team roles, all clients, content, & analytics. |
| **Admin** (`agency_admin`) | Agency Dashboard | Operations head: manages Managers, Editors, clients, content, & analytics (cannot edit Super Admin/Admins). |
| **Manager** (`manager`) | Agency Dashboard | SMM/SME: manages assigned clients, content plans, calendar, task assignments, & scoped reports. |
| **Editor / Designer** (`editor_designer`) | Agency Dashboard | Execution role: works in `My Workspace`, updates live work status, & edits assigned/created posts. |
| **Client** (`client`) | Client Portal | Brand stakeholder: views own posts/calendar, comments, & approves or requests revisions. |

---

## 1. Super Admin (`super_admin`)
- **Exclusive Control:** Edit agency workspace settings (`/settings`), invite/promote/demote **Admins** (`/team`), and permanently delete clients/posts.
- **Team & Work:** Assign work, change roles (`Admin` / `Manager` / `Editor`), activate/deactivate, or remove any team member.
- **Content & Analytics:** Unified all-client or client-wise Content Calendar (`/calendar`), HTML bulk import, Work Monitoring (`/monitoring`), and full Reports (`/reports`) with Date + Client filters.

## 2. Admin (`agency_admin`)
- **Team:** Invite/manage `Manager` and `Editor / Designer` members (assign work, change role, deactivate/remove). Cannot touch `Super Admin` or other `Admins`.
- **Clients & Platforms:** Full client CRUD, client invites, social account connections (`/platforms`), and team assignments.
- **Content & Reports:** All-client/client-wise Calendar, HTML import, Work Monitoring, and Reports (with Client filter).

## 3. Manager — SMM / SME (`manager`)
- **Scoped Clients:** Views and manages only their assigned clients & connected platforms.
- **Content & Tasks:** Create/edit/schedule posts, assign tasks to Editors/Designers, import HTML plans, drag-and-drop reschedule, and review work in `/monitoring`.
- **Reports:** Scoped analytics for their assigned clients and posts.

## 4. Editor / Designer (`editor_designer`)
- **My Workspace (`/workspace`):** View assigned tasks, update live `currentWork` status, and move task status (`pending` → `in_progress` → `submitted`).
- **Content (`/posts`, `/calendar`):** Draft captions, upload media, and edit/reschedule only their own assigned/created posts. No access to Clients, Team, Monitoring, or Reports.

## 5. Client (`client`)
- **Isolated Client Portal (`/client-dashboard`, `/client-posts`, `/client-calendar`, `/client-approvals`):** Strictly scoped to their own `clientId`.
- **Review & Approval:** View scheduled posts with platform previews, comment on posts, and **Approve / Reject / Request Revisions** in one click with real-time notifications.
