import { describe, it, expect, vi, beforeAll } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Auth from "@/pages/Auth";
import { TermsAcceptanceDialog } from "@/components/auth/TermsAcceptanceDialog";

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

const mockSignUp = vi.fn().mockResolvedValue({ error: null, confirmationRequired: false });

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: null,
    role: null,
    loading: false,
    recovering: false,
    signUp: mockSignUp,
    signIn: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      updateUser: vi.fn(),
      resetPasswordForEmail: vi.fn(),
    },
  },
}));

describe("TermsAcceptanceDialog", () => {
  it("requires scrolling to the bottom before enabling acceptance", () => {
    const onAccept = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <TermsAcceptanceDialog
        open={true}
        onOpenChange={onOpenChange}
        accepted={false}
        onAccept={onAccept}
      />
    );

    const scrollEl = screen.getByTestId("terms-scroll-container");
    Object.defineProperty(scrollEl, "scrollHeight", { configurable: true, value: 1000 });
    Object.defineProperty(scrollEl, "clientHeight", { configurable: true, value: 350 });
    Object.defineProperty(scrollEl, "scrollTop", { configurable: true, writable: true, value: 0 });

    fireEvent.scroll(scrollEl);
    const acceptButton = screen.getByRole("button", { name: /I Accept All Rules/i });
    expect(acceptButton).toBeDisabled();

    // Scroll to bottom
    scrollEl.scrollTop = 650;
    fireEvent.scroll(scrollEl);
    expect(acceptButton).toBeEnabled();

    fireEvent.click(acceptButton);
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("Auth signup Terms & Conditions check", () => {
  it("blocks signup until Terms & Conditions are accepted and opens the policy dialog", () => {
    render(
      <MemoryRouter initialEntries={["/signup"]}>
        <Auth />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Candidate"));
    fireEvent.change(screen.getByPlaceholderText("John Doe"), { target: { value: "Tanmay Anand" } });
    fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "tanmay@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "password123" } });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByText(/Terms & Conditions \(Government Policy\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Please read and accept all Terms & Conditions to register\./i)).toBeInTheDocument();
  });
});
