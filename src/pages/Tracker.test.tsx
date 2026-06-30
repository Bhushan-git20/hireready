import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("renders staged applications and supports edit and delete workflows", async () => {
    const user = userEvent.setup();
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
        status: "interview",
        notes: "Round 2 scheduled",
        applied_date: "2026-11-20",
        created_at: "2026-11-20T10:00:00Z",
      },
    ];

    const updateEqUser = vi.fn().mockResolvedValue({ error: null });
    const updateEqId = vi.fn().mockReturnValue({ eq: updateEqUser });
    const updateMock = vi.fn().mockReturnValue({ eq: updateEqId });

    const deleteEq = vi.fn().mockResolvedValue({ error: null });
    const deleteMock = vi.fn().mockReturnValue({ eq: deleteEq });

    const mockTableQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockApps, error: null }),
        }),
      }),
      update: updateMock,
      delete: deleteMock,
    };

    vi.mocked(supabase.from).mockReturnValue(mockTableQuery as unknown as ReturnType<typeof supabase.from>);

    render(
      <BrowserRouter>
        <Tracker />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Microsoft")).toBeInTheDocument();
      expect(screen.getByText("Software Engineer")).toBeInTheDocument();
      expect(screen.getByText("Round 2 scheduled")).toBeInTheDocument();
      expect(screen.getByText("1 RECORD(S) RETRIEVED")).toBeInTheDocument();
    });

    // Edit workflow
    await user.click(screen.getByRole("button", { name: /Edit Microsoft/i }));
    const notesInput = screen.getByLabelText(/SYSTEM NOTES/i);
    await user.clear(notesInput);
    await user.type(notesInput, "Final round cleared");
    await user.click(screen.getByRole("button", { name: /UPDATE RECORD/i }));

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          company: "Microsoft",
          role: "Software Engineer",
          notes: "Final round cleared",
        })
      );
    });

    // Delete workflow
    await user.click(screen.getByRole("button", { name: /Delete Microsoft/i }));
    expect(screen.getByText(/CONFIRM RECORD DELETION/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /DELETE RECORD/i }));

    await waitFor(() => {
      expect(deleteEq).toHaveBeenCalledWith("id", "app-1");
    });
  });

  it("creates a new application via the modal", async () => {
    const user = userEvent.setup();
    const mockUser = { id: "test-user-id" } as unknown as User;

    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: mockUser },
      error: null,
    });

    const insertMock = vi.fn().mockResolvedValue({ error: null });
    const mockTableQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
      insert: insertMock,
    };

    vi.mocked(supabase.from).mockReturnValue(mockTableQuery as unknown as ReturnType<typeof supabase.from>);

    render(
      <BrowserRouter>
        <Tracker />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /STAGE NEW JOB/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /STAGE NEW JOB/i }));
    await user.type(screen.getByLabelText(/COMPANY NAME/i), "Acme Labs");
    await user.type(screen.getByLabelText(/ROLE \/ POSITION/i), "Backend Engineer");
    await user.click(screen.getByRole("button", { name: /SAVE RECORD/i }));

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "test-user-id",
          company: "Acme Labs",
          role: "Backend Engineer",
          status: "applied",
        })
      );
    });
  });
});
