import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MotionReveal } from "@/components/ui/motion";
import { useToast } from "@/hooks/use-toast";
import { useAuth, type AppRole } from "@/hooks/useAuth";
import {
  adminDeleteUser,
  adminUpdateUserRole,
  type AdminUserRecord,
} from "@/services/adminService";
import { useAdminPortal } from "./AdminContext";
import { Search, Shield, Trash2, Users } from "lucide-react";

type RoleFilter = "all" | AppRole;

const ROLE_BADGE_STYLES: Record<AppRole, string> = {
  admin: "bg-primary/15 text-primary border-primary/30",
  institution: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25",
  recruiter: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  candidate: "bg-secondary text-muted-foreground border-border",
};

const AdminUsers = () => {
  const { user } = useAuth();
  const { snapshot, refresh } = useAdminPortal();
  const { toast } = useToast();

  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [search, setSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);

  const filteredUsers = snapshot.users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        (u.email?.toLowerCase().includes(q) ?? false) ||
        u.user_id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleRoleChange = async (target: AdminUserRecord, nextRole: AppRole) => {
    if (target.role === nextRole) return;
    setBusyUserId(target.user_id);
    try {
      const res = await adminUpdateUserRole({
        targetUserId: target.user_id,
        role: nextRole,
      });
      if (!res.ok) {
        toast({
          title: "Role update failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Role updated",
        description: `${target.full_name} is now assigned role "${nextRole}".`,
      });
      await refresh();
    } finally {
      setBusyUserId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyUserId(deleteTarget.user_id);
    try {
      const res = await adminDeleteUser({
        targetUserId: deleteTarget.user_id,
        adminId: user?.id,
      });
      if (!res.ok) {
        toast({
          title: "Delete failed",
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "User removed",
        description: `${deleteTarget.full_name} has been deleted.`,
      });
      await refresh();
    } finally {
      setBusyUserId(null);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <MotionReveal variant="up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "admin", "institution", "recruiter", "candidate"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize transition-colors ${
                  roleFilter === r
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground border border-border/60 hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or user ID..."
              className="pl-9 rounded-full"
            />
          </div>
        </div>
      </MotionReveal>

      <MotionReveal variant="up" delay={60}>
        <div className="bg-card rounded-3xl shadow-soft border border-border/50 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> User
                  </span>
                </TableHead>
                <TableHead>Email / ID</TableHead>
                <TableHead>Current Role</TableHead>
                <TableHead>Assign Role</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                    No matching users found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((account) => {
                  const isSelf = account.user_id === user?.id || account.email === user?.email;
                  return (
                    <TableRow key={account.user_id}>
                      <TableCell>
                        <div className="font-medium text-foreground flex items-center gap-2">
                          {account.full_name}
                          {isSelf && (
                            <Badge variant="outline" className="rounded-full text-[10px]">
                              You
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Joined {new Date(account.created_at).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm text-foreground">{account.email || "—"}</div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {account.user_id}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={`rounded-full capitalize ${ROLE_BADGE_STYLES[account.role]}`}>
                          {account.role === "admin" && <Shield className="w-3 h-3 mr-1" />}
                          {account.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={account.role}
                          disabled={busyUserId === account.user_id || isSelf}
                          onValueChange={(val) => void handleRoleChange(account, val as AppRole)}
                        >
                          <SelectTrigger className="w-36 h-8 rounded-full text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="candidate">Candidate</SelectItem>
                            <SelectItem value="recruiter">Recruiter</SelectItem>
                            <SelectItem value="institution">Institution</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2.5 rounded-full text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                          disabled={busyUserId === account.user_id || isSelf}
                          onClick={() => setDeleteTarget(account)}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Delete
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </MotionReveal>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User Account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <span className="font-semibold text-foreground">{deleteTarget?.full_name}</span> ({deleteTarget?.email || deleteTarget?.user_id}) along with their certificates and role assignments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDelete()}
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminUsers;
