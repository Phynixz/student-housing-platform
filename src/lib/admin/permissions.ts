const sections = {
  owner: [
    "clients",
    "students",
    "landlords",
    "bookings",
    "rooms",
    "properties",
    "reviews",
    "inventory",
    "inspections",
    "operations",
    "payments",
    "applications",
    "activity",
    "settings",
    "staff",
    "reports",
    "notifications",
  ],
  manager: [
    "clients",
    "students",
    "landlords",
    "bookings",
    "rooms",
    "properties",
    "reviews",
    "inventory",
    "inspections",
    "operations",
    "applications",
    "reports",
    "notifications",
  ],
  finance: ["payments", "notifications"],
  support: ["inspections", "operations", "notifications"],
};

export type StaffRole = keyof typeof sections;

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && Object.hasOwn(sections, value);
}

export function canAccess(role: StaffRole, path: string) {
  const section = path.split(/[?#]/)[0].split("/")[2];
  return !section ? role === "owner" : sections[role].includes(section);
}

export function staffHome(role: StaffRole) {
  return role === "owner" ? "/admin" : role === "manager" ? "/admin/properties" : "/admin/" + sections[role][0];
}
