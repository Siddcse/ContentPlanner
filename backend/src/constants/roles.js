const ROLES = {
  SUPER_ADMIN: 'super_admin',
  AGENCY_ADMIN: 'agency_admin',
  MANAGER: 'manager',
  EDITOR_DESIGNER: 'editor_designer',
  CLIENT: 'client',
  // Legacy alias kept only for backward-compatible checks
  TEAM_MEMBER: 'team_member',
};

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.AGENCY_ADMIN];
const MANAGEMENT_ROLES = [ROLES.SUPER_ADMIN, ROLES.AGENCY_ADMIN, ROLES.MANAGER];
const WORKER_ROLES = [ROLES.EDITOR_DESIGNER, ROLES.TEAM_MEMBER];
const AGENCY_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.AGENCY_ADMIN,
  ROLES.MANAGER,
  ROLES.EDITOR_DESIGNER,
  ROLES.TEAM_MEMBER,
];

const isAdminRole = (role) => ADMIN_ROLES.includes(role);
const isManagementRole = (role) => MANAGEMENT_ROLES.includes(role);
const isWorkerRole = (role) => WORKER_ROLES.includes(role);

module.exports = {
  ROLES,
  ADMIN_ROLES,
  MANAGEMENT_ROLES,
  WORKER_ROLES,
  AGENCY_ROLES,
  isAdminRole,
  isManagementRole,
  isWorkerRole,
};
