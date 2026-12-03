import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Careers from "@/pages/Careers";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: null,
    role: null,
    signOut: vi.fn(),
  }),
}));

describe("Careers page", () => {
  it("renders hiring closed for now and hiring soon messaging", () => {
    render(
      <MemoryRouter>
        <Careers />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/We Will Be Hiring Soon/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Closed Hiring for Now/i).length).toBeGreaterThan(0);
  });
});
