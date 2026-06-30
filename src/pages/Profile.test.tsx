import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profile } from "./Profile";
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

describe("Profile (Developer Profile)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads existing profile and saves updates", async () => {
    const user = userEvent.setup();
    const onProfileUpdate = vi.fn();
    const mockUser = { id: "user-1" } as unknown as User;

    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: mockUser },
      error: null,
    });

    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const mockProfileQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              full_name: "Bhushan Damisetti",
              college: "VIIT",
              cgpa: "8.5",
              graduation_year: "2026",
              skills: ["React", "TypeScript"],
              target_roles: ["Frontend Engineer"],
              experience_text: "Fresher",
              projects_text: "HireReady",
              resume_text: "Resume content here",
            },
            error: null,
          }),
        }),
      }),
      upsert: upsertMock,
    };

    vi.mocked(supabase.from).mockReturnValue(mockProfileQuery as unknown as ReturnType<typeof supabase.from>);

    render(<Profile onProfileUpdate={onProfileUpdate} />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Bhushan Damisetti")).toBeInTheDocument();
      expect(screen.getByText("React")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /SAVE SYSTEM VARIABLES/i }));

    await waitFor(() => {
      expect(upsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "user-1",
          full_name: "Bhushan Damisetti",
          skills: ["React", "TypeScript"],
        }),
        { onConflict: "user_id" }
      );
      expect(onProfileUpdate).toHaveBeenCalled();
    });
  });
});
