import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MotionReveal } from "@/components/ui/motion";
import { useAdminPortal } from "./AdminContext";
import { Activity, CheckCircle2, Search, ShieldCheck, XCircle } from "lucide-react";

type LogView = "audit" | "verification";

const AdminAuditLogs = () => {
  const { snapshot } = useAdminPortal();
  const [view, setView] = useState<LogView>("audit");
  const [search, setSearch] = useState("");

  const filteredAudit = snapshot.auditLogs.filter((entry) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.action.toLowerCase().includes(q) ||
      (entry.target_id?.toLowerCase().includes(q) ?? false) ||
      (entry.target_type?.toLowerCase().includes(q) ?? false)
    );
  });

  const filteredVerify = snapshot.verificationLogs.filter((entry) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.certificate_id.toLowerCase().includes(q) ||
      entry.status.toLowerCase().includes(q) ||
      entry.recruiter_id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <MotionReveal variant="up">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={view === "audit" ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setView("audit")}
            >
              <Activity className="w-4 h-4 mr-1.5" />
              Admin Audit Trail ({snapshot.auditLogs.length})
            </Button>
            <Button
              type="button"
              variant={view === "verification" ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setView("verification")}
            >
              <ShieldCheck className="w-4 h-4 mr-1.5" />
              Verification Logs ({snapshot.verificationLogs.length})
            </Button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, target, or cert ID..."
              className="pl-9 rounded-full"
            />
          </div>
        </div>
      </MotionReveal>

      <MotionReveal variant="up" delay={60}>
        <div className="bg-card rounded-3xl shadow-soft border border-border/50 overflow-hidden">
          {view === "audit" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Target Type</TableHead>
                  <TableHead>Target ID</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAudit.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                      No admin audit logs recorded.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAudit.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <Badge variant="secondary" className="rounded-full font-mono text-xs">
                          {entry.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground capitalize">
                        {entry.target_type || "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{entry.target_id || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                        {entry.details ? JSON.stringify(entry.details) : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(entry.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Certificate ID</TableHead>
                  <TableHead>Recruiter ID</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Trust Score</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVerify.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                      No verification logs found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredVerify.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>
                        <code className="px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-mono">
                          {log.certificate_id}
                        </code>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {log.recruiter_id}
                      </TableCell>
                      <TableCell>
                        {log.status === "verified" ? (
                          <Badge className="bg-success/10 text-success border-success/25 rounded-full">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Verified
                          </Badge>
                        ) : (
                          <Badge className="bg-destructive/10 text-destructive border-destructive/25 rounded-full">
                            <XCircle className="w-3 h-3 mr-1" />
                            {log.status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold">{log.trust_score}%</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </MotionReveal>
    </div>
  );
};

export default AdminAuditLogs;
