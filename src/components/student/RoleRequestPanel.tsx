import { useState, useEffect, useCallback } from "react";
import { Building2, Clock, CheckCircle2, XCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface RoleRequestRow {
  id: string;
  requested_role: "recruiter" | "institution";
  organization_name: string;
  status: "pending" | "approved" | "rejected";
  review_notes: string | null;
  created_at: string;
}

export function RoleRequestPanel() {
  const { user, role } = useAuth();
  const [requests, setRequests] = useState<RoleRequestRow[]>([]);
  const [requestedRole, setRequestedRole] = useState<"recruiter" | "institution">("recruiter");
  const [organizationName, setOrganizationName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await supabase
        .from("role_requests")
        .select("id, requested_role, organization_name, status, review_notes, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (data) setRequests(data as RoleRequestRow[]);
    } catch {
      // Ignore if table not yet deployed
    }
  }, [user]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  if (role !== "candidate") return null;

  const hasPending = requests.some((r) => r.status === "pending");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!user.email_confirmed_at) {
      toast.error("Verify your email address before requesting elevated access.");
      return;
    }
    if (organizationName.trim().length < 2 || justification.trim().length < 10) {
      toast.error("Provide your organization name and at least 10 characters of verification context.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from("role_requests").insert({
        user_id: user.id,
        requested_role: requestedRole,
        organization_name: organizationName.trim(),
        official_email: officialEmail.trim() || null,
        justification: justification.trim(),
      });

      if (error) {
        toast.error("Could not submit role request. You may already have a pending request.");
        return;
      }

      toast.success("Verification request submitted for administrator review.");
      setOrganizationName("");
      setOfficialEmail("");
      setJustification("");
      await loadRequests();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-card rounded-3xl p-6 shadow-soft border border-border/50 space-y-4">
      <div>
        <h3 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" />
          Recruiter / Institution Access Request
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Elevated roles require administrator verification. Submit your organization details for approval.
        </p>
      </div>

      {requests.length > 0 && (
        <div className="space-y-2">
          {requests.slice(0, 3).map((req) => (
            <div
              key={req.id}
              className="flex items-center justify-between p-3 rounded-xl bg-secondary/40 border border-border/50 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground capitalize">
                  {req.requested_role} — {req.organization_name}
                </p>
                {req.review_notes && (
                  <p className="text-muted-foreground mt-0.5">{req.review_notes}</p>
                )}
              </div>
              <span className="inline-flex items-center gap-1 font-medium capitalize">
                {req.status === "approved" && <CheckCircle2 className="w-3.5 h-3.5 text-success" />}
                {req.status === "pending" && <Clock className="w-3.5 h-3.5 text-warning" />}
                {req.status === "rejected" && <XCircle className="w-3.5 h-3.5 text-destructive" />}
                {req.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {!hasPending && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="req-role" className="text-xs">Requested Role</Label>
              <select
                id="req-role"
                value={requestedRole}
                onChange={(e) => setRequestedRole(e.target.value as "recruiter" | "institution")}
                className="w-full h-9 rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="recruiter">Recruiter</option>
                <option value="institution">Institution</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="req-org" className="text-xs">Organization Name *</Label>
              <Input
                id="req-org"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g., IIT Delhi / Acme Hiring"
                className="h-9"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="req-email" className="text-xs">Official Organization Email (Optional)</Label>
            <Input
              id="req-email"
              type="email"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
              placeholder="registrar@institution.edu"
              className="h-9"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="req-just" className="text-xs">Verification Details *</Label>
            <Textarea
              id="req-just"
              rows={2}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Provide your role, official domain, and credential verification purpose..."
            />
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={submitting}>
            <Send className="w-3.5 h-3.5 mr-1.5" />
            {submitting ? "Submitting..." : "Submit Verification Request"}
          </Button>
        </form>
      )}
    </div>
  );
}
