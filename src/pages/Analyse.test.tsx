import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router-dom";
import { Analyse } from "./Analyse";
import { supabase } from "../lib/supabase";
import type { Session } from "@supabase/supabase-js";

vi.mock("../lib/supabase", () => {
  return {
    supabase: {
      auth: {
        getSession: vi.fn(),
      },
      functions: {
        invoke: vi.fn(),
      },
    },
  };
});

describe("Analyse (JD Analyser Form)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders JD input fields and submit button", () => {
    render(
      <BrowserRouter>
        <Analyse />
      </BrowserRouter>
    );

    expect(screen.getByText(/JD/i)).toBeInTheDocument();
    expect(screen.getByText(/ANALYSER/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/COMPANY NAME/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/ROLE \/ POSITION/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/JOB DESCRIPTION TEXT/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /INITIALIZE SEMANTIC REASONING/i })
    ).toBeInTheDocument();
  });

  it("submits job description and renders analysis outcome", async () => {
    const user = userEvent.setup();

    const mockSession = {
      user: { id: "test-user-id" },
    } as unknown as Session;

    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: mockSession },
      error: null,
    });

    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: {
        success: true,
        analysis: {
          fit_grade: "A",
          fit_score: 92,
          should_apply: true,
          recommendation: "Great fit for entry-level React developer.",
          matching_skills: [{ skill: "React", strength: "strong" }],
          skill_gaps: [{ skill: "Docker", priority: "nice-to-have", weeks_to_learn: 2 }],
          role_summary: "Frontend Web Developer",
          red_flags: [],
        },
        analysis_id: "test-analysis-id",
      },
      error: null,
    });

    render(
      <BrowserRouter>
        <Analyse />
      </BrowserRouter>
    );

    const companyInput = screen.getByLabelText(/COMPANY NAME/i);
    const roleInput = screen.getByLabelText(/ROLE \/ POSITION/i);
    const jdInput = screen.getByLabelText(/JOB DESCRIPTION TEXT/i);

    await user.type(companyInput, "Google");
    await user.type(roleInput, "Frontend Engineer");
    await user.type(jdInput, "Looking for experienced React and TypeScript engineer.");

    const submitBtn = screen.getByRole("button", { name: /INITIALIZE SEMANTIC REASONING/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText("92%")).toBeInTheDocument();
      expect(screen.getByText(/SHOULD APPLY \(YES\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Great fit for entry-level React developer/i)).toBeInTheDocument();
      expect(screen.getByText("React")).toBeInTheDocument();
    });
  });
});
