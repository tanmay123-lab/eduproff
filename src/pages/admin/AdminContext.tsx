import { createContext, useContext } from "react";
import type { AdminDashboardSnapshot } from "@/services/adminService";

export interface AdminPortalContextValue {
  snapshot: AdminDashboardSnapshot;
  loading: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

export const AdminPortalContext = createContext<AdminPortalContextValue | null>(null);

export function useAdminPortal(): AdminPortalContextValue {
  const ctx = useContext(AdminPortalContext);
  if (!ctx) {
    throw new Error("useAdminPortal must be used inside AdminDashboard");
  }
  return ctx;
}
