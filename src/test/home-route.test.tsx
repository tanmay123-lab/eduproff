import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { HomeRoute } from "@/components/HomeRoute";

const mockUseAuth = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/pages/Index", () => ({
  default: () => <div>Public Landing Page</div>,
}));

function renderHomeAtRoot() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/student" element={<div>Candidate Dashboard Page</div>} />
        <Route path="/recruiter" element={<div>Recruiter Dashboard Page</div>} />
        <Route path="/institution" element={<div>Institution Dashboard Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("HomeRoute", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it("renders the public landing page when signed out", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
      recovering: false,
    });

    renderHomeAtRoot();
    expect(screen.getByText("Public Landing Page")).toBeInTheDocument();
  });

  it("redirects signed-in candidate to /student", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "usr_1", email: "recuriter@example.com" },
      role: "candidate",
      loading: false,
      recovering: false,
    });

    renderHomeAtRoot();
    expect(screen.getByText("Candidate Dashboard Page")).toBeInTheDocument();
    expect(screen.queryByText("Public Landing Page")).not.toBeInTheDocument();
  });

  it("redirects signed-in recruiter to /recruiter", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "usr_2", email: "rec@example.com" },
      role: "recruiter",
      loading: false,
      recovering: false,
    });

    renderHomeAtRoot();
    expect(screen.getByText("Recruiter Dashboard Page")).toBeInTheDocument();
  });

  it("redirects signed-in institution to /institution", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "usr_3", email: "inst@example.com" },
      role: "institution",
      loading: false,
      recovering: false,
    });

    renderHomeAtRoot();
    expect(screen.getByText("Institution Dashboard Page")).toBeInTheDocument();
  });

  it("shows loading state without flashing landing page while signed-in role resolves", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "usr_1", email: "recuriter@example.com" },
      role: null,
      loading: true,
      recovering: false,
    });

    const { container } = renderHomeAtRoot();
    expect(screen.queryByText("Public Landing Page")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("renders public landing page instead of spinning forever when loading finishes without a role", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "usr_1", email: "norole@example.com" },
      role: null,
      loading: false,
      recovering: false,
    });

    const { container } = renderHomeAtRoot();
    expect(screen.getByText("Public Landing Page")).toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});
