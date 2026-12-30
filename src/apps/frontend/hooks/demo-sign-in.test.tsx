import { MockClient } from "@medplum/mock";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

import constant from "../constants";
import { AuthenticationProvider } from "../providers";
import { internalServerErrorResponse } from "../test-medplum";
import { TestProviders } from "../test-providers";
import type { DemoPatient } from "../types";
import useDemoSignIn from "./demo-sign-in.hook";

const createDemoPatient = (name: string, email: string): DemoPatient => ({
  name,
  journey: "Seen once",
  record: "One urgent care visit.",
  sources: ["Cedar Urgent Care"],
  email,
  password: "synthetic-password",
});

describe("useDemoSignIn", () => {
  it("ignores a second demo sign-in while one is running", async () => {
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockReturnValue(new Promise(() => {}));
    const wrapper = ({ children }: PropsWithChildren) => (
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>{children}</AuthenticationProvider>
      </TestProviders>
    );
    const { result } = renderHook(() => useDemoSignIn(), { wrapper });

    act(() => {
      void result.current.signInAsDemoPatient(
        createDemoPatient("Eleanor Walsh", "eleanor.walsh@example.com"),
      );
    });
    await waitFor(() => expect(result.current.isSignInLoading).toBe(true));
    await act(async () => {
      await result.current.signInAsDemoPatient(
        createDemoPatient("Liam Carter", "liam.carter@example.com"),
      );
    });

    expect(startLogin).toHaveBeenCalledTimes(1);
    expect(startLogin).toHaveBeenCalledWith(
      expect.objectContaining({ email: "eleanor.walsh@example.com" }),
    );
  });

  it("shows the general message when Medplum fails unexpectedly", async () => {
    const medplum = new MockClient({
      profile: null,
      fetch: async () => internalServerErrorResponse(),
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <TestProviders medplum={medplum}>
        <AuthenticationProvider>{children}</AuthenticationProvider>
      </TestProviders>
    );
    const { result } = renderHook(() => useDemoSignIn(), { wrapper });

    await act(async () => {
      await result.current.signInAsDemoPatient(
        createDemoPatient("Eleanor Walsh", "eleanor.walsh@example.com"),
      );
    });

    expect(result.current.signInError).toBe(constant.DEFAULT_ERROR_MESSAGE);
  }, 15000);
});
