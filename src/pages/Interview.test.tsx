import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router-dom";
import { Interview } from "./Interview";
import { supabase } from "../lib/supabase";
import type { Session, User } from "@supabase/supabase-js";

vi.mock("../lib/supabase", () => {
  return {
    supabase: {
      auth: {
        getUser: vi.fn(),
        getSession: vi.fn(),
      },
      from: vi.fn(),
      functions: {
        invoke: vi.fn(),
      },
    },
  };
});

describe("Interview (AI Interview Prep)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const mockUser = { id: "user-1" } as unknown as User;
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
  });

  it("renders JD input and standby state", () => {
    render(
      <BrowserRouter>
        <Interview />
      </BrowserRouter>
    );

    expect(screen.getByRole("heading", { name: /INTERVIEW PREP/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/JOB SPECIFICATION TEXT/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /GENERATE INTERVIEW PREP/i })).toBeInTheDocument();
    expect(screen.getByText(/INTERVIEW LOGIC STANDBY/i)).toBeInTheDocument();
  });

  it("generates validated STAR questions and displays example-answer disclaimer", async () => {
    const user = userEvent.setup();
    const mockSession = { user: { id: "user-1" } } as unknown as Session;

    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: mockSession },
      error: null,
    });

    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: {
        success: true,
        questions: [
          {
            question: "Tell me about a challenging React state bug you resolved.",
            why_asked: "Checks debugging depth.",
            framework: "Situation -> Task -> Action -> Result",
            example_answer: "While building a tracker UI, I fixed a stale closure bug.",
            follow_ups: ["How did you prevent regressions?"],
          },
        ],
      },
      error: null,
    });

    render(
      <BrowserRouter>
        <Interview />
      </BrowserRouter>
    );

    await user.type(
      screen.getByLabelText(/JOB SPECIFICATION TEXT/i),
      "Seeking a Frontend Engineer with React and TypeScript experience."
    );
    await user.click(screen.getByRole("button", { name: /GENERATE INTERVIEW PREP/i }));

    await waitFor(() => {
      expect(screen.getByText(/AI-GENERATED PRACTICE EXAMPLES/i)).toBeInTheDocument();
      expect(
        screen.getByText(/not verified personal experience/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Tell me about a challenging React state bug you resolved\./i)
      ).toBeInTheDocument();
    });
  });

  it("shows an error alert when server returns malformed question schema", async () => {
    const user = userEvent.setup();
    const mockSession = { user: { id: "user-1" } } as unknown as Session;

    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: mockSession },
      error: null,
    });

    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: {
        success: true,
        questions: [{ question: "Incomplete item" }],
      },
      error: null,
    });

    render(
      <BrowserRouter>
        <Interview />
      </BrowserRouter>
    );

    await user.type(
      screen.getByLabelText(/JOB SPECIFICATION TEXT/i),
      "Seeking a Backend Engineer with PostgreSQL and Deno skills."
    );
    await user.click(screen.getByRole("button", { name: /GENERATE INTERVIEW PREP/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText(/invalid or incomplete question format/i)).toBeInTheDocument();
    });
  });
});
