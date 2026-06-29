import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { Tracker } from "./Tracker";
import { supabase } from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

vi.mock("../lib/supabase", () => {
  return {
    supabase: {
      auth: {
        getUser: vi.fn(),
      },
      from: vi.fn(),
    },
  };
});

describe("Tracker (Application Tracker)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders tracker metrics and empty message when no applications exist", async () => {
    const mockUser = { id: "test-user-id" } as unknown as User;

    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: mockUser },
      error: null,
    });

    const mockSelectQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    };

    vi.mocked(supabase.from).mockReturnValue(mockSelectQuery as unknown as ReturnType<typeof supabase.from>);

    render(
      <BrowserRouter>
        <Tracker />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /APPLICATION/i })).toBeInTheDocument();
      expect(screen.getByText(/TOTAL STAGED/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /STAGE NEW JOB/i })).toBeInTheDocument();
      expect(screen.getByText(/Tracker registry containing no active rows/i)).toBeInTheDocument();
    });
  });

  it("renders staged applications list correctly", async () => {
    const mockUser = { id: "test-user-id" } as unknown as User;

    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: mockUser },
      error: null,
    });

    const mockApps = [
      {
        id: "app-1",
        user_id: "test-user-id",
        company: "Microsoft",
        role: "Software Engineer",
        status: "applied",
        fit_grade: "A",
        applied_date: "2026-11-20",
        created_at: "2026-11-20T10:00:00Z",
      },
    ];

    const mockSelectQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockApps, error: null }),
        }),
      }),
    };

    vi.mocked(supabase.from).mockReturnValue(mockSelectQuery as unknown as ReturnType<typeof supabase.from>);

    render(
      <BrowserRouter>
        <Tracker />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Microsoft")).toBeInTheDocument();
      expect(screen.getByText("Software Engineer")).toBeInTheDocument();
      expect(screen.getByText("A")).toBeInTheDocument();
      expect(screen.getByText("1 RECORD(S) RETRIEVED")).toBeInTheDocument();
    });
  });
});
