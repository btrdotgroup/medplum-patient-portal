import {
  badRequest,
  createReference,
  MedplumClient,
  OperationOutcomeError,
  unauthorizedTokenExpired,
} from "@medplum/core";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import { MINUTE_IN_MILLISECONDS, newPatient } from "../../test-medplum";
import {
  answerWith,
  eleanor,
  readPatientEmail,
  REQUEST_PATH,
  startMedplumServer,
} from "../../test-medplum-server";
import { answerSignIn, createMedplumAccessToken } from "../../test-sign-in";
import { mockSignUp, SIGN_UP_DETAILS } from "../../test-sign-up";
import MedplumService from "../medplum/medplum.service";
import AuthenticationService from "./authentication.service";

describe("AuthenticationService.signOut", () => {
  it("ends the session though the browser has no room for the note that the patient signed out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No room", "QuotaExceededError");
    });
    const medplum = new MockClient({ profile: HomerSimpson });
    const signOut = vi.spyOn(medplum, "signOut").mockResolvedValue();

    await new AuthenticationService(medplum).signOut();

    expect(signOut).toHaveBeenCalledOnce();
    expect(
      localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY),
    ).toBeNull();
  });

  it("keeps a note that a patient signed out earlier though the browser has no room to write it again", async () => {
    localStorage.setItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY, "true");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No room", "QuotaExceededError");
    });
    const medplum = new MockClient({ profile: HomerSimpson });
    vi.spyOn(medplum, "signOut").mockResolvedValue();

    await new AuthenticationService(medplum).signOut();

    expect(localStorage.getItem(constant.PATIENT_SIGN_OUT_STORAGE_KEY)).toBe(
      "true",
    );
  });
});

const HOUR_IN_MILLISECONDS = 60 * MINUTE_IN_MILLISECONDS;

const readLastActivity = () =>
  Number(localStorage.getItem(constant.LAST_ACTIVITY_STORAGE_KEY));

const storeLastActivity = (time: number) => {
  localStorage.setItem(constant.LAST_ACTIVITY_STORAGE_KEY, String(time));
  return time;
};

const signIn = (medplum: MedplumClient) =>
  new AuthenticationService(medplum).signIn("patient@example.com", "password");

const answerFinishedSignUp = (medplum: MockClient) => {
  answerSignIn(medplum, newPatient);
  vi.spyOn(medplum, "startNewPatient").mockRejectedValue(
    new OperationOutcomeError(badRequest(constant.LOGIN_HAS_MEMBERSHIP_REASON)),
  );
};

const createClientWithRenewableSession = () => {
  const project = {
    reference: `${RESOURCE_TYPE.PROJECT}/synthetic-project`,
  };
  const answers = new Map<string, () => unknown>([
    [
      "/auth/login",
      () => ({ login: "synthetic-login", code: "synthetic-code" }),
    ],
    [
      "/oauth2/token",
      () => ({
        access_token: createMedplumAccessToken(HOUR_IN_MILLISECONDS / 1000),
        refresh_token: "synthetic-refresh-token",
        profile: createReference(HomerSimpson),
        project,
      }),
    ],
    ["/auth/me", () => ({ profile: HomerSimpson, project })],
  ]);
  const fetch = vi.fn(
    async (url: string) =>
      new Response(JSON.stringify(answers.get(new URL(url).pathname)?.()), {
        headers: { "content-type": "application/json" },
      }),
  );
  return {
    fetch,
    medplum: new MedplumClient({
      baseUrl: "https://medplum.example.test/",
      fetch,
    }),
  };
};

const signUp = (medplum: MedplumClient) =>
  new AuthenticationService(medplum).signUp(SIGN_UP_DETAILS);

const finishSignUp = (medplum: MedplumClient) =>
  new AuthenticationService(medplum).signUp({
    ...SIGN_UP_DETAILS,
    loginIdentifier: "synthetic-login",
  });

const stopClock = () => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
};

const sleepDuring = (
  medplum: MockClient,
  request: "startLogin" | "startNewPatient" | "startNewUser",
) => {
  const send = vi.mocked(medplum[request]).getMockImplementation();
  vi.mocked(medplum[request]).mockImplementation((...parameters: unknown[]) => {
    vi.setSystemTime(Date.now() + HOUR_IN_MILLISECONDS);
    return (send as (...parameters: unknown[]) => never)(...parameters);
  });
};

describe("The time of the last activity", () => {
  it.each([
    {
      way: "signing in",
      answer: answerSignIn,
      requests: ["startLogin"] as const,
      startSession: signIn,
    },
    {
      way: "creating an account",
      answer: mockSignUp,
      requests: ["startNewUser", "startNewPatient"] as const,
      startSession: signUp,
    },
    {
      way: "signing in to an account created moments before",
      answer: answerFinishedSignUp,
      requests: ["startNewPatient", "startLogin"] as const,
      startSession: finishSignUp,
    },
  ])(
    "is the time of the press, not of Medplum's answers, before Medplum starts the session, when $way",
    async ({ answer, requests, startSession }) => {
      stopClock();
      const medplum = new MockClient({ profile: null });
      answer(medplum);
      requests.forEach((request) => sleepDuring(medplum, request));
      const pressedAt = Date.now();
      storeLastActivity(pressedAt - HOUR_IN_MILLISECONDS);
      const timesAtSessionStart: number[] = [];
      const processCode = medplum.processCode.bind(medplum);
      medplum.processCode = async (code) => {
        timesAtSessionStart.push(readLastActivity());
        return processCode(code);
      };

      await startSession(medplum);

      expect(timesAtSessionStart).toEqual([pressedAt]);
      expect(Date.now()).toBe(
        pressedAt + requests.length * HOUR_IN_MILLISECONDS,
      );
    },
  );

  it("is the time of the press when Medplum's client sends a lost request again after the computer slept", async () => {
    stopClock();
    const { fetch, medplum } = createClientWithRenewableSession();
    const pressedAt = Date.now();
    fetch.mockImplementationOnce(async () => {
      vi.setSystemTime(pressedAt + HOUR_IN_MILLISECONDS);
      throw new TypeError("Failed to fetch");
    });

    const signingIn = signIn(medplum);
    await vi.runAllTimersAsync();
    await signingIn;

    expect(medplum.getProfile()).toEqual(HomerSimpson);
    expect(
      fetch.mock.calls.filter(([url]) => url.endsWith("/auth/login")),
    ).toHaveLength(2);
    expect(readLastActivity()).toBe(pressedAt);
  });

  it("is the time of the press after a sign-in, though the time stored was in the future", async () => {
    stopClock();
    const medplum = new MockClient({ profile: null });
    answerSignIn(medplum);
    const pressedAt = Date.now();
    storeLastActivity(pressedAt + HOUR_IN_MILLISECONDS);

    await signIn(medplum);

    expect(readLastActivity()).toBe(pressedAt);
  });

  it("is written over in one step at sign-in, so that no other tab finds it missing", async () => {
    stopClock();
    const medplum = new MockClient({ profile: null });
    answerSignIn(medplum);
    const pressedAt = Date.now();
    storeLastActivity(pressedAt - HOUR_IN_MILLISECONDS);
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");

    await signIn(medplum);

    expect(readLastActivity()).toBe(pressedAt);
    expect(removeItem).toHaveBeenCalledWith(
      constant.PATIENT_SIGN_OUT_STORAGE_KEY,
    );
    expect(removeItem).not.toHaveBeenCalledWith(
      constant.LAST_ACTIVITY_STORAGE_KEY,
    );
  });

  it("is removed, and the sign-in finishes, when the browser refuses to replace it", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const medplum = new MockClient({ profile: null });
    answerSignIn(medplum);
    storeLastActivity(Date.now() - HOUR_IN_MILLISECONDS);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No room", "QuotaExceededError");
    });

    const response = await signIn(medplum);

    expect(response.data).toBe(HomerSimpson);
    expect(localStorage.getItem(constant.LAST_ACTIVITY_STORAGE_KEY)).toBeNull();
    expect(consoleError).toHaveBeenCalledWith(expect.any(DOMException));
  });

  it("stays as it was when Medplum refuses the password", async () => {
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockRejectedValue(
      new OperationOutcomeError(badRequest("Email or password is invalid")),
    );
    const lastActivity = storeLastActivity(Date.now() - HOUR_IN_MILLISECONDS);

    await expect(signIn(medplum)).rejects.toThrow(OperationOutcomeError);

    expect(readLastActivity()).toBe(lastActivity);
  });

  it("stays as it was when the account needs a sign-in step the portal does not support", async () => {
    const medplum = new MockClient({ profile: null });
    vi.spyOn(medplum, "startLogin").mockResolvedValue({
      login: "synthetic-login",
    });
    const lastActivity = storeLastActivity(Date.now() - HOUR_IN_MILLISECONDS);

    await expect(signIn(medplum)).rejects.toThrow(
      constant.UNSUPPORTED_SIGN_IN_STEP_ERROR,
    );

    expect(readLastActivity()).toBe(lastActivity);
  });

  it("stays as it was when a stored session is restored", async () => {
    const medplum = new MockClient({ profile: HomerSimpson });
    const lastActivity = storeLastActivity(Date.now() - HOUR_IN_MILLISECONDS);

    await new AuthenticationService(medplum).restoreSession();

    expect(medplum.getProfile()).toBe(HomerSimpson);
    expect(readLastActivity()).toBe(lastActivity);
  });

  it("stays as it was when Medplum's client renews the session by itself", async () => {
    const { fetch, medplum } = createClientWithRenewableSession();
    await signIn(medplum);
    expect(medplum.getProfile()).toEqual(HomerSimpson);
    const requestCount = fetch.mock.calls.length;
    const lastActivity = storeLastActivity(Date.now() - HOUR_IN_MILLISECONDS);

    await medplum.refreshIfExpired(2 * HOUR_IN_MILLISECONDS);

    expect(fetch.mock.calls.length).toBeGreaterThan(requestCount);
    expect(medplum.getProfile()).toEqual(HomerSimpson);
    expect(readLastActivity()).toBe(lastActivity);
  });
});

const startHeldSignIn = async (
  heldPath: typeof REQUEST_PATH.LOGIN | typeof REQUEST_PATH.TOKEN,
) => {
  onTestFinished(() => void vi.useRealTimers());
  const server = startMedplumServer();
  server.holdRequests(({ path }) => path === heldPath);
  const medplum = MedplumService.createMedplumClient();
  const signingIn = Promise.allSettled([
    new AuthenticationService(medplum).signIn(
      readPatientEmail(eleanor),
      "synthetic-password",
    ),
  ]);
  await vi.waitFor(() => expect(server.heldRequests).toHaveLength(1));
  server.answerAtOnce();
  const [{ answer }] = server.heldRequests;
  const readRefusal = async (): Promise<unknown> => {
    const [outcome] = await signingIn;
    expect(medplum.getActiveLogin()).toBeUndefined();
    return outcome.status === "rejected" ? outcome.reason : undefined;
  };
  return { answer, readRefusal };
};

const answerTokenIssuedAt = (issuedAt: number) =>
  answerWith(200, {
    access_token: createMedplumAccessToken(
      HOUR_IN_MILLISECONDS / 1000,
      "synthetic-login",
      issuedAt,
    ),
    profile: createReference(eleanor),
  });

describe("A new token refused as expired", () => {
  it("keeps Medplum's reason when its server refuses it", async () => {
    const { answer, readRefusal } = await startHeldSignIn(REQUEST_PATH.TOKEN);

    answer(answerWith(400, unauthorizedTokenExpired));

    const refusal = await readRefusal();
    expect(refusal).toBeInstanceOf(OperationOutcomeError);
    expect(refusal).toHaveProperty("outcome", unauthorizedTokenExpired);
  });

  it.each([
    {
      cause: "the clock when the token was on its way for less than its hour",
      secondsFast: 5,
      secondsWaited: 3598,
      message: constant.DEVICE_CLOCK_ERROR,
    },
    {
      cause: "no clock when a right one reached the token's end on the way",
      secondsFast: 0,
      secondsWaited: 3599.5,
      message: constant.DEFAULT_ERROR_MESSAGE,
    },
  ])("blames $cause", async ({ message, secondsFast, secondsWaited }) => {
    const issuedAt = Date.parse("2026-12-31T10:00:00.600Z");
    const pressedAt = issuedAt + secondsFast * 1000;
    vi.setSystemTime(pressedAt);
    const { answer, readRefusal } = await startHeldSignIn(REQUEST_PATH.TOKEN);

    vi.setSystemTime(pressedAt + secondsWaited * 1000);
    answer(answerTokenIssuedAt(issuedAt));

    expect(await readRefusal()).toMatchObject({ message });
  });

  it("blames the clock when the hour passed before the token was asked for", async () => {
    const pressedAt = Date.now() + 2 * HOUR_IN_MILLISECONDS;
    vi.setSystemTime(pressedAt);
    const { answer, readRefusal } = await startHeldSignIn(REQUEST_PATH.LOGIN);

    vi.setSystemTime(pressedAt + HOUR_IN_MILLISECONDS);
    answer();

    expect(await readRefusal()).toMatchObject({
      message: constant.DEVICE_CLOCK_ERROR,
    });
  });
});
