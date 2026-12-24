import { MockClient } from "@medplum/mock";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import routes from "../constants/routes";
import { AuthenticationProvider } from "../providers";
import { TestProviders } from "../test-providers";
import { signIn } from "../test-sign-in";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

vi.mock("../configuration", () => ({
  configuration: {
    medplumServerAddress: "http://localhost:8103/",
    medplumProjectIdentifier: "test-project",
    isPasswordResetEnabled: false,
    isSignUpEnabled: true,
    demoPatients: [],
  },
}));

const renderRoutes = (
  path: string,
  medplum = new MockClient({ profile: null }),
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return router;
};

describe("ApplicationRoutes with the password reset turned off", () => {
  it.each([routes.SIGN_IN, routes.FORGOT_PASSWORD, routes.RESET_PASSWORD])(
    "shows the sign-in page, without a link to reset a password, at %s",
    async (path) => {
      const router = renderRoutes(path);

      expect(await screen.findByTestId("sign-in")).toBeInTheDocument();
      expect(
        screen.queryByTestId("forgot-password-link"),
      ).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
    },
  );

  it.each([routes.FORGOT_PASSWORD, routes.RESET_PASSWORD])(
    "opens Home for a visitor who opened %s and signed in",
    async (path) => {
      const user = userEvent.setup();
      const medplum = new MockClient({ profile: null });
      const router = renderRoutes(path, medplum);

      await signIn(user, medplum);

      expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(routes.HOME);
    },
  );
});
