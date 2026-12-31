import type { MockClient } from "@medplum/mock";
import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { newPatient } from "./test-medplum";
import type { SignUpParameters } from "./types";

export const SIGN_UP_DETAILS = {
  email: "riley@example.com",
  firstName: "Riley",
  lastName: "Synthetic",
  password: "synthetic-password-91",
} satisfies SignUpParameters;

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

export const signUp = async (
  user: ReturnType<typeof userEvent.setup>,
  email: string = SIGN_UP_DETAILS.email,
) => {
  await user.type(
    await screen.findByTestId("first-name"),
    SIGN_UP_DETAILS.firstName,
  );
  await user.type(screen.getByTestId("last-name"), SIGN_UP_DETAILS.lastName);
  await user.type(screen.getByTestId("email"), email);
  await user.type(screen.getByTestId("password"), SIGN_UP_DETAILS.password);
  await user.click(screen.getByTestId("continue"));
};
