import { allOk, badRequest } from "@medplum/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import constant from "../constants";
import routes from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { MedplumService } from "../services";
import { demoPatient } from "../test-demo-patient";
import { MINUTE_IN_MILLISECONDS } from "../test-medplum";
import {
  answerWith,
  eleanor,
  readPatientEmail,
  REQUEST_PATH,
  riley,
  startMedplumServer,
} from "../test-medplum-server";
import { buildLinkPath } from "../test-password-reset";
import { TestProviders } from "../test-providers";
import { fillSignInForm } from "../test-sign-in";
import { signUp } from "../test-sign-up";
import { EVERY_PAGE_TEST_TIME_LIMIT, FIRST_PAGE_WAIT } from "../test-timeouts";
import type { DemoPatient } from "../types";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

type RequestPath = (typeof REQUEST_PATH)[keyof typeof REQUEST_PATH];

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isPasswordResetEnabled: true,
  isSignUpEnabled: true,
  demoPatients: [] as DemoPatient[],
}));

vi.mock("../configuration", () => ({ configuration: mockedConfiguration }));

mockedConfiguration.demoPatients = [
  { ...demoPatient, email: readPatientEmail(eleanor) },
];

const TWO_HOURS_IN_MINUTES = 120;

const setDeviceClock = (minutesFast: number) =>
  vi.setSystemTime(
    vi.getRealSystemTime() + minutesFast * MINUTE_IN_MILLISECONDS,
  );

const openPortal = (path: string, minutesFast = TWO_HOURS_IN_MINUTES) => {
  onTestFinished(() => void vi.useRealTimers());
  setDeviceClock(minutesFast);
  const server = startMedplumServer();
  const medplum = MedplumService.createMedplumClient();
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  const answerNext = async (
    requestPath: RequestPath,
    response: Response,
    send: () => Promise<void>,
  ) => {
    server.holdRequests(({ path: sentPath }) => sentPath === requestPath);
    await send();
    await waitFor(() => expect(server.heldRequests).toHaveLength(1));
    server.answerAtOnce();
    const [heldRequest] = server.heldRequests.splice(0);
    await act(async () => heldRequest.answer(response));
  };
  return { answerNext, medplum, server, user: userEvent.setup() };
};

const expectClockMessage = async (
  testIdentifier: string,
  message: string = constant.DEVICE_CLOCK_ERROR,
) => {
  const error = await screen.findByTestId(testIdentifier, {}, FIRST_PAGE_WAIT);
  expect(error).toHaveAttribute("role", "alert");
  expect(error).toHaveTextContent(message);
  expect(error).not.toHaveTextContent("Token expired");
  return error;
};

const expectNewAccountMessage = async () => {
  const error = await expectClockMessage(
    "sign-up-error",
    constant.INCOMPLETE_SIGN_UP_CLOCK_ERROR,
  );
  expect(error).toHaveTextContent(constant.INCOMPLETE_SIGN_UP_ERROR);
};

const findGreeting = () =>
  screen.findByTestId("home-greeting", {}, FIRST_PAGE_WAIT);

const findDemoPatient = () =>
  screen.findByTestId("demo-patient-sign-in", {}, FIRST_PAGE_WAIT);

beforeEach(() => sessionStorage.clear());

describe("Signing in on a device whose clock is two hours fast", () => {
  it(
    "asks for the right date and time, leaves no session, and works once they are right",
    async () => {
      const { medplum, user } = openPortal(routes.SIGN_IN);

      await fillSignInForm(user, readPatientEmail(eleanor));

      await expectClockMessage("sign-in-error");
      expect(medplum.getAccessToken()).toBeUndefined();
      expect(medplum.getActiveLogin()).toBeUndefined();

      setDeviceClock(0);
      await user.click(screen.getByTestId("sign-in"));

      expect(await findGreeting()).toHaveTextContent("Eleanor");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it.each([
    { page: "the sign-in page", path: routes.SIGN_IN },
    { page: "the first page", path: routes.HOME },
  ])(
    "asks a demo patient for the right date and time on $page, and works once they are right",
    async ({ path }) => {
      const { user } = openPortal(path);

      await user.click(await findDemoPatient());

      await expectClockMessage("demo-patient-sign-in-error");

      setDeviceClock(0);
      await user.click(await findDemoPatient());

      expect(await findGreeting()).toHaveTextContent("Eleanor");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it(
    "says that the new account is created and how to sign in to it, and signs the person in on Continue once the date and time are right",
    async () => {
      const { answerNext, server, user } = openPortal(routes.SIGN_UP);

      await signUp(user, readPatientEmail(riley));

      await expectNewAccountMessage();

      const pressContinueAgain = () =>
        answerNext(
          REQUEST_PATH.NEW_PATIENT,
          answerWith(400, badRequest(constant.LOGIN_HAS_MEMBERSHIP_REASON)),
          () => user.click(screen.getByTestId("continue")),
        );
      await pressContinueAgain();
      await expectNewAccountMessage();

      setDeviceClock(0);
      await pressContinueAgain();

      expect(await findGreeting()).toHaveTextContent("Riley");
      expect(
        server.sentRequests.filter(
          ({ path }) => path === REQUEST_PATH.NEW_USER,
        ),
      ).toHaveLength(1);
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it(
    "asks for the right date and time after a password reset",
    async () => {
      const { answerNext, user } = openPortal(buildLinkPath());
      await screen.findByTestId("save-password", {}, FIRST_PAGE_WAIT);
      await user.type(screen.getByTestId("password"), "synthetic-password-91");
      await answerNext(REQUEST_PATH.SET_PASSWORD, answerWith(200, allOk), () =>
        user.click(screen.getByTestId("save-password")),
      );
      await screen.findByTestId("password-changed");

      await user.click(screen.getByTestId("sign-in-link"));
      await fillSignInForm(user, readPatientEmail(eleanor));

      await expectClockMessage("sign-in-error");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it("shows Medplum's own reason for a wrong password", async () => {
    const { answerNext, user } = openPortal(routes.SIGN_IN);

    await answerNext(
      REQUEST_PATH.LOGIN,
      answerWith(400, badRequest("Email or password is invalid")),
      () => fillSignInForm(user, readPatientEmail(eleanor)),
    );

    const error = await screen.findByTestId("sign-in-error");
    expect(error).toHaveTextContent("Email or password is invalid");
    expect(error).not.toHaveTextContent(constant.DEVICE_CLOCK_ERROR);
  });
});

describe("Signing in on a device whose clock is less than an hour fast, or slow", () => {
  it.each([
    { clock: "59 minutes fast", minutesFast: 59 },
    { clock: "two hours slow", minutesFast: -TWO_HOURS_IN_MINUTES },
  ])(
    "opens Home when the clock is $clock",
    async ({ minutesFast }) => {
      const { user } = openPortal(routes.SIGN_IN, minutesFast);

      await fillSignInForm(user, readPatientEmail(eleanor));

      expect(await findGreeting()).toHaveTextContent("Eleanor");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );
});
