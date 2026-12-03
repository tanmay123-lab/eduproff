import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RecruiterDashboard from "@/pages/recruiter/RecruiterDashboard";
import RecruiterOverview from "@/pages/recruiter/RecruiterOverview";
import RecruiterStudents from "@/pages/recruiter/RecruiterStudents";
import RecruiterShortlist from "@/pages/recruiter/RecruiterShortlist";
import { mapVerificationStatusToAuthenticity } from "@/services/recruiterTalentService";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "rec_1", email: "hr@acme.com", email_confirmed_at: "2026-01-01T00:00:00Z" },
    session: null,
    role: "recruiter",
    loading: false,
    recovering: false,
    signUp: vi.fn(),
    signIn: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: null, error: null }),
    },
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn().mockResolvedValue({
          data: { signedUrl: "https://example.supabase.co/signed/cert.png" },
          error: null,
        }),
      })),
    },
    from: vi.fn((table: string) => {
      if (table === "certificates") {
        return {
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({
            data: [
              {
                id: "cert-genuine-1",
                user_id: "stu-1",
                title: "B.Tech Computer Science",
                issuer: "IIT Delhi",
                issue_date: "2025-06-10",
                certificate_url: "stu-1/cert-genuine-1.png",
                verification_status: "verified",
                verification_message: "Verified against IIT Delhi registry",
                created_at: "2026-02-01T10:00:00Z",
              },
              {
                id: "cert-fake-1",
                user_id: "stu-2",
                title: "MBA Finance",
                issuer: "Claimed University",
                issue_date: "2024-05-01",
                certificate_url: "stu-2/cert-fake-1.pdf",
                verification_status: "failed",
                verification_message: "Certificate ID not found in university records",
                created_at: "2026-02-02T10:00:00Z",
              },
            ],
            error: null,
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({
            data: [
              { user_id: "stu-1", full_name: "Riya Deshmukh" },
              { user_id: "stu-2", full_name: "Karan Malhotra" },
            ],
            error: null,
          }),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    }),
  },
}));

describe("Recruiter portal layout and authenticity views", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    localStorage.clear();
  });

  it("maps certificate verification_status to genuine / not_genuine / pending", () => {
    expect(mapVerificationStatusToAuthenticity("verified")).toBe("genuine");
    expect(mapVerificationStatusToAuthenticity("failed")).toBe("not_genuine");
    expect(mapVerificationStatusToAuthenticity("invalid")).toBe("not_genuine");
    expect(mapVerificationStatusToAuthenticity("pending")).toBe("pending");
  });

  it("renders redesigned full-width RecruiterDashboard with student names, certificates, and Genuine/Not Genuine badges", async () => {
    render(
      <MemoryRouter initialEntries={["/recruiter"]}>
        <Routes>
          <Route path="/recruiter" element={<RecruiterDashboard />}>
            <Route index element={<RecruiterOverview />} />
            <Route path="students" element={<RecruiterStudents />} />
            <Route path="shortlist" element={<RecruiterShortlist />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/Hello, hr!/i)).toBeInTheDocument();
    expect(screen.getByText("Quick Certificate Check")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Riya Deshmukh")).toBeInTheDocument();
      expect(screen.getByText("Karan Malhotra")).toBeInTheDocument();
    });

    expect(screen.getByText("B.Tech Computer Science")).toBeInTheDocument();
    expect(screen.getByText("MBA Finance")).toBeInTheDocument();
    expect(screen.getAllByText("Genuine").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not Genuine").length).toBeGreaterThan(0);
  });

  it("filters by Not Genuine and opens the uploaded certificate inspector", async () => {
    render(
      <MemoryRouter initialEntries={["/recruiter"]}>
        <RecruiterOverview />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Riya Deshmukh")).toBeInTheDocument();
      expect(screen.getByText("Karan Malhotra")).toBeInTheDocument();
    });

    const notGenuineFilter = screen.getByRole("button", { name: /Not Genuine \(1\)/i });
    fireEvent.click(notGenuineFilter);

    expect(screen.queryByText("Riya Deshmukh")).not.toBeInTheDocument();
    expect(screen.getByText("Karan Malhotra")).toBeInTheDocument();

    const viewCertButton = screen.getByRole("button", { name: /View Certificate/i });
    fireEvent.click(viewCertButton);

    await waitFor(() => {
      expect(
        screen.getByText(/NOT GENUINE — Failed Authenticity Verification/i)
      ).toBeInTheDocument();
      expect(screen.getByText("Uploaded Certificate Document")).toBeInTheDocument();
    });
  });

  it("renders RecruiterStudents authenticity ledger with student names and certificate verdicts", async () => {
    render(
      <MemoryRouter initialEntries={["/recruiter/students"]}>
        <RecruiterStudents />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Riya Deshmukh")).toBeInTheDocument();
      expect(screen.getByText("Karan Malhotra")).toBeInTheDocument();
    });

    expect(screen.getByText("B.Tech Computer Science")).toBeInTheDocument();
    expect(screen.getByText("MBA Finance")).toBeInTheDocument();
  });
});
