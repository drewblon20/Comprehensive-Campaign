import type { Level, Role } from "@prisma/client";
import { AREAS } from "./hierarchy";

/** Roles that use a paid staff seat. */
export const STAFF_ROLES: Role[] = ["OWNER", "ADMIN", "STAFF"];

export const isStaff = (r: Role) => STAFF_ROLES.includes(r);
export const canManageTeam = (r: Role) => r === "OWNER" || r === "ADMIN";
export const canManageBilling = (r: Role) => r === "OWNER";
/** Staff edit everything in the campaign; board and volunteers only their own prospects. */
export const canEditCampaignData = (r: Role) => isStaff(r);

// ---------- access levels ----------
// Role decides what someone may manage (team, settings). Level decides how
// much campaign information they see. Admins approve each person's level.

export const LEVELS: Level[] = ["EXECUTIVE", "DIRECTOR", "OFFICER", "ASSOCIATE"];

export const LEVEL_LABEL: Record<Level, string> = {
  EXECUTIVE: "Executive",
  DIRECTOR: "Director",
  OFFICER: "Officer or manager",
  ASSOCIATE: "Associate or coordinator",
};

export const LEVEL_EXAMPLES: Record<Level, string> = {
  EXECUTIVE: "Vice president, chief advancement officer, executive director",
  DIRECTOR: "Director of development, director of major gifts",
  OFFICER: "Major gift officer, annual giving manager",
  ASSOCIATE: "Development associate, coordinator, gift processor",
};

/** What each level sees, for the Team page and profile. */
export const LEVEL_ACCESS: Record<Level, string> = {
  EXECUTIVE: "Everything, including the Leadership page and everyone's activity",
  DIRECTOR: "All prospects and gifts, and their own team's activity",
  OFFICER: "All prospects and gifts",
  ASSOCIATE: "Their own prospects, and gifts",
};

type Who = { role: Role; level: Level };

/** Associates (and board and volunteers) see only the prospects assigned to them. */
export const seesAllProspects = (s: Who) => isStaff(s.role) && s.level !== "ASSOCIATE";
export const canSeeLeadership = (s: Who) => s.role === "OWNER" || (isStaff(s.role) && s.level === "EXECUTIVE");
/** Directors see their own team's time; executives see everyone's. */
export const canSeeTeamActivity = (s: Who) => canSeeLeadership(s) || (isStaff(s.role) && s.level === "DIRECTOR");

export const TEAMS = AREAS.map((a) => a.name);

/** The campaign flight simulator: switched on for the organization, and only for vice presidents and AVPs (tiers 6 to 8). */
export const CAMPAIGN_SIM_TIER = 6;
export const canSimulateCampaign = (s: { role: Role; tier: number; org: { features: readonly string[] } }) => s.org.features.includes("CAMPAIGN_SIM") && isStaff(s.role) && s.tier >= CAMPAIGN_SIM_TIER;
