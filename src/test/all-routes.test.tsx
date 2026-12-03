import { describe, it, expect, vi, beforeAll } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Index from "@/pages/Index";
import HowItWorks from "@/pages/HowItWorks";
import Demo from "@/pages/Demo";
import About from "@/pages/About";
import Careers from "@/pages/Careers";
import Support from "@/pages/Support";
import Privacy from "@/pages/Privacy";
import Terms from "@/pages/Terms";
import Auth from "@/pages/Auth";
import PublicVerify from "@/pages/PublicVerify";
import NotFound from "@/pages/NotFound";
import Student from "@/pages/Student";
import Verify from "@/pages/Verify";
import GenerateCV from "@/pages/GenerateCV";
import UploadSuccess from "@/pages/UploadSuccess";
import UploadFailed from "@/pages/UploadFailed";
import RecruiterOverview from "@/pages/recruiter/RecruiterOverview";
import RecruiterStudents from "@/pages/recruiter/RecruiterStudents";
import RecruiterShortlist from "@/pages/recruiter/RecruiterShortlist";
import InstitutionOverview from "@/pages/institution/InstitutionOverview";
import IssueCertificate from "@/pages/institution/IssueCertificate";
import IssuedCertificates from "@/pages/institution/IssuedCertificates";
import VerificationLogs from "@/pages/institution/VerificationLogs";
import InstitutionAnalytics from "@/pages/institution/InstitutionAnalytics";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  window.scrollTo = vi.fn();
});

vi.mock("jspdf", () => ({
  default: vi.fn(),
}));

vi.mock("@/hooks/useOcrReader", () => ({
  useOcrReader: () => ({
    isReading: false,
    progress: null,
    result: null,
    error: null,
    scanFile: vi.fn(),
    reset: vi.fn(),
  }),
}));

const stableUser = {
  id: "usr_test_1",
  email: "test@eduproof.app",
  email_confirmed_at: "2026-01-01T00:00:00Z",
};

const stableAuth = {
  user: stableUser,
  session: null,
  role: "candidate" as const,
  loading: false,
  recovering: false,
  signUp: vi.fn(),
  signIn: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => stableAuth,
}));

vi.mock("@/hooks/useCertificates", () => ({
  useCertificates: () => ({
    certificates: [],
    loading: false,
    error: null,
    addCertificate: vi.fn(),
    updateCertificateStatus: vi.fn(),
    deleteCertificate: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      updateUser: vi.fn(),
      resetPasswordForEmail: vi.fn(),
    },
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: null, error: null }),
    },
    from: vi.fn(() => {
      const builder: Record<string, unknown> = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        in: vi.fn(() => builder),
        order: vi.fn(() => builder),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        then: (resolve: (value: { data: unknown[]; error: null }) => void) =>
          Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return builder;
    }),
  },
}));

describe("All website pages render without blank screens", () => {
  const pages: Array<[string, JSX.Element]> = [
    ["/", <Index />],
    ["/how-it-works", <HowItWorks />],
    ["/demo", <Demo />],
    ["/about", <About />],
    ["/careers", <Careers />],
    ["/support", <Support />],
    ["/privacy", <Privacy />],
    ["/terms", <Terms />],
    ["/auth", <Auth />],
    ["/check", <PublicVerify />],
    ["/not-found", <NotFound />],
    ["/student", <Student />],
    ["/verify", <Verify />],
    ["/generate-cv", <GenerateCV />],
    ["/upload-success", <UploadSuccess />],
    ["/upload-failed", <UploadFailed />],
    ["/recruiter", <RecruiterOverview />],
    ["/recruiter/students", <RecruiterStudents />],
    ["/recruiter/shortlist", <RecruiterShortlist />],
    ["/institution", <InstitutionOverview />],
    ["/institution/issue", <IssueCertificate />],
    ["/institution/certificates", <IssuedCertificates />],
    ["/institution/logs", <VerificationLogs />],
    ["/institution/analytics", <InstitutionAnalytics />],
  ];

  it.each(pages)("renders %s with visible content", async (path, element) => {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        {element}
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(container.textContent?.trim().length).toBeGreaterThan(20);
    });
  });
});
