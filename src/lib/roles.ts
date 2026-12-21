export type MemberRole = "owner" | "admin" | "dentist" | "reception";

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Dono(a)",
  admin: "Administrador(a)",
  dentist: "Dentista",
  reception: "Recepção",
};

/** Papéis que podem ser atribuídos por convite ou alteração (dono é fixo). */
export const ASSIGNABLE_ROLES: MemberRole[] = ["admin", "dentist", "reception"];

export function isManager(role: MemberRole | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function isMemberRole(value: unknown): value is MemberRole {
  return value === "owner" || value === "admin" || value === "dentist" || value === "reception";
}
