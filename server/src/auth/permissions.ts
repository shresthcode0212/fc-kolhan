import { UserRole } from "@prisma/client";

export const managementPermissions = [
  "dashboard:read",
  "players:read",
  "players:write",
  "teams:read",
  "teams:write",
  "fixtures:read",
  "fixtures:write",
  "matches:read",
  "matches:write",
  "academy-applications:read",
  "academy-applications:review",
  "academy-applications:documents:download",
  "coach-applications:read",
  "coach-applications:review",
  "coach-applications:documents:download",
  "batches:read",
  "batches:write",
  "attendance:read",
  "attendance:write",
  "finance:read",
  "finance:write",
  "documents:read",
  "documents:write",
  "news:read",
  "news:write",
  "media:read",
  "media:write",
  "reports:read",
  "staff:manage",
  "activity-logs:read",
  "settings:read",
  "settings:write"
] as const;

export type ManagementPermission = (typeof managementPermissions)[number];

export const managerDefaultPermissions: ManagementPermission[] = [
  "dashboard:read",
  "players:read",
  "players:write",
  "teams:read",
  "academy-applications:read",
  "academy-applications:review",
  "academy-applications:documents:download",
  "coach-applications:read",
  "coach-applications:review",
  "coach-applications:documents:download",
  "reports:read"
];

export const viewerDefaultPermissions: ManagementPermission[] = [
  "dashboard:read",
  "players:read",
  "teams:read"
];

export function defaultPermissionsForRole(role: UserRole): ManagementPermission[] {
  if (role === UserRole.MANAGER) return [...managerDefaultPermissions];
  if (role === UserRole.VIEWER) return [...viewerDefaultPermissions];
  return [];
}

export function hasManagementPermission(user: { role: UserRole; permissions: string[] }, permission: string): boolean {
  return user.role === UserRole.ADMIN || user.permissions.includes(permission);
}
