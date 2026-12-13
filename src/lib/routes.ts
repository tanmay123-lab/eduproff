import type { UserRole } from "@/hooks/useAuth";

export function getDashboardPath(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "recruiter") return "/recruiter";
  if (role === "institution") return "/institution";
  return "/student";
}
