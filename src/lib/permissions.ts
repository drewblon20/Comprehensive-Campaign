import type { Role } from "@prisma/client";

/** Roles that use a paid staff seat. */
export const STAFF_ROLES: Role[] = ["OWNER", "ADMIN", "STAFF"];

export const isStaff = (r: Role) => STAFF_ROLES.includes(r);
export const canManageTeam = (r: Role) => r === "OWNER" || r === "ADMIN";
export const canManageBilling = (r: Role) => r === "OWNER";
/** Staff edit everything in the campaign; board and volunteers only their own prospects. */
export const canEditCampaignData = (r: Role) => isStaff(r);
