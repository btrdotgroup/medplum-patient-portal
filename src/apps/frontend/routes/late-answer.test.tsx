import { createReference } from "@medplum/core";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import constant from "../constants";
import routes, { MEDICATIONS_TAB } from "../constants/routes";
import "../pages/landing/landing.page";
import { AuthenticationProvider } from "../providers";
import { MedplumService } from "../services";
import { createMedicationRequest } from "../test-medplum";
import {
  answerUnauthorized,
  eleanor,
  liam,
  readPatientEmail,
  REQUEST_PATH,
  startMedplumServer,
  type SentRequest,
} from "../test-medplum-server";
import { TestProviders } from "../test-providers";
import { fillSignInForm } from "../test-sign-in";
import { EVERY_PAGE_TEST_TIME_LIMIT, FIRST_PAGE_WAIT } from "../test-timeouts";
import { ApplicationRoutes } from "./index";
import { routeObjects } from "./route-objects";

type User = ReturnType<typeof userEvent.setup>;

const ELEANOR_MEDICATION = "Synthetic lisinopril";
const LIAM_MEDICATION = "Synthetic amoxicillin";

const isRecordRequest = ({ path }: SentRequest) =>
  !Object.values<string>(REQUEST_PATH).includes(path);

const expectSignedInAs = async (name: string) =>
  waitFor(
    () => expect(screen.getByTestId("home-greeting")).toHaveTextContent(name),
    FIRST_PAGE_WAIT,
  );

const openTab = () => {
  const medplum = MedplumService.createMedplumClient();
  const router = createMemoryRouter(routeObjects, {
    initialEntries: [routes.HOME],
  });
  const { container } = render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  return { container, medplum, router };
};

const startPortal = async () => {
  const server = startMedplumServer();
  await createMedicationRequest(
    server.records,
    ELEANOR_MEDICATION,
    "2026-01-05",
    { subject: createReference(eleanor) },
  );
  await createMedicationRequest(server.records, LIAM_MEDICATION, "2026-01-06", {
    subject: createReference(liam),
  });
  server.storeSession(eleanor);
  const { medplum, router } = openTab();
  await expectSignedInAs("Eleanor");
  return { medplum, router, server, user: userEvent.setup() };
};

const signInAsLiam = async (user: User) => {
  await fillSignInForm(user, readPatientEmail(liam));
  await expectSignedInAs("Liam");
};

const openMedications = async (user: User) => {
  const [link] = within(screen.getByTestId("sidebar"))
    .getAllByTestId("navigation-link")
    .filter((element) => element.getAttribute("href") === routes.MEDICATIONS);
  await user.click(link);
};

const signOut = (user: User) =>
  user.click(within(screen.getByTestId("sidebar")).getByTestId("sign-out"));

const startPortalWithOpenRequests = async () => {
  const portal = await startPortal();
  const { server, user } = portal;
  server.holdRequests(isRecordRequest);
  await openMedications(user);
  await waitFor(() =>
    expect(server.heldRequests.length).toBeGreaterThanOrEqual(3),
  );
  await signOut(user);
  await screen.findByTestId("email");
  server.answerAtOnce();
  return {
    ...portal,
    answerEleanorsRequests: (createAnswer: () => Response) =>
      act(async () => {
        for (const { answer } of server.heldRequests) {
          answer(createAnswer());
        }
        await new Promise((resolve) => setTimeout(resolve));
      }),
  };
};

beforeEach(() => sessionStorage.clear());

describe("An answer that arrives after the patient who asked has signed out", () => {
  it(
    "leaves the next patient signed in, with their own records, when it is unauthorized",
    async () => {
      const { answerEleanorsRequests, medplum, router, user } =
        await startPortalWithOpenRequests();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
      await signInAsLiam(user);

      await answerEleanorsRequests(answerUnauthorized);

      await expectSignedInAs("Liam");
      expect(medplum.getActiveLogin()?.profile).toEqual(createReference(liam));
      await openMedications(user);
      const list = await screen.findByTestId(`${MEDICATIONS_TAB.ALL.key}-list`);
      expect(list).toHaveTextContent(LIAM_MEDICATION);
      expect(list).not.toHaveTextContent(ELEANOR_MEDICATION);
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );

  it(
    "lets the next patient's sign-in finish when it is unauthorized and comes in the middle of it",
    async () => {
      const { answerEleanorsRequests, server, user } =
        await startPortalWithOpenRequests();
      const requestsAtSignOut = server.heldRequests.length;
      server.holdRequests(({ path }) => path === REQUEST_PATH.LOGIN);
      await fillSignInForm(user, readPatientEmail(liam));
      await waitFor(() =>
        expect(server.heldRequests).toHaveLength(requestsAtSignOut + 1),
      );
      const [signInRequest] = server.heldRequests.splice(requestsAtSignOut);

      await answerEleanorsRequests(answerUnauthorized);
      signInRequest.answer();

      await expectSignedInAs("Liam");
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );
});

describe("An unauthorized answer to the patient who is signed in", () => {
  it(
    "ends their session and shows the sign-in page",
    async () => {
      const { medplum, router, server, user } = await startPortal();
      server.holdRequests(isRecordRequest);
      await openMedications(user);
      await waitFor(() => expect(server.heldRequests).not.toHaveLength(0));

      act(() => server.heldRequests[0].answer(answerUnauthorized()));

      expect(await screen.findByTestId("email")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(routes.SIGN_IN);
      expect(medplum.getActiveLogin()).toBeUndefined();
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );
});

describe("The sign-out after a period without activity", () => {
  it(
    "ends the session and says why in every tab",
    async () => {
      const server = startMedplumServer();
      server.storeSession(eleanor);
      const tabs = [openTab(), openTab()].map(({ container, medplum }) => ({
        medplum,
        tab: within(container),
      }));
      for (const { tab } of tabs) {
        await tab.findByTestId("home-greeting", {}, FIRST_PAGE_WAIT);
      }

      localStorage.setItem(constant.LAST_ACTIVITY_STORAGE_KEY, "1");
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });

      for (const { medplum, tab } of tabs) {
        expect(
          await tab.findByTestId("inactivity-sign-out-notice"),
        ).toBeInTheDocument();
        expect(medplum.getAccessToken()).toBeUndefined();
        expect(medplum.getActiveLogin()).toBeUndefined();
      }
    },
    EVERY_PAGE_TEST_TIME_LIMIT,
  );
});
