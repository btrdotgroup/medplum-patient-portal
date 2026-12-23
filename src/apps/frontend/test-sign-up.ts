import type { MockClient } from "@medplum/mock";
import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { newPatient } from "./test-medplum";

export const mockSignUp = (medplum: MockClient) => {
  vi.spyOn(medplum, "startNewUser").mockResolvedValue({
    login: "synthetic-login",
  });
  vi.spyOn(medplum, "startNewPatient").mockResolvedValue({
    login: "synthetic-login",
    code: "synthetic-code",
  });
  vi.spyOn(medplum, "processCode").mockImplementation(async () => {
    medplum.mock.setProfile(newPatient);
    return newPatient;
  });
};

export const signUp = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(await screen.findByTestId("first-name"), "Riley");
  await user.type(screen.getByTestId("last-name"), "Synthetic");
  await user.type(screen.getByTestId("email"), "riley@example.com");
  await user.type(screen.getByTestId("password"), "synthetic-password-91");
  await user.click(screen.getByTestId("continue"));
};
