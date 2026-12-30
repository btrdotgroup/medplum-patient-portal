import {
  badRequest,
  createReference,
  OperationOutcomeError,
} from "@medplum/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RESOURCE_TYPE } from "../../constants/fhir";
import {
  answerUnauthorized,
  answerWith,
  eleanor,
  liam,
  readPatientEmail,
  refuseToken,
  REQUEST_PATH,
  riley,
  startMedplumServer,
  type SentRequest,
} from "../../test-medplum-server";
import { watchPageReload } from "../../test-page-reload";
import { SIGN_UP_DETAILS } from "../../test-sign-up";
import AuthenticationService from "../authentication/authentication.service";
import MedplumService from "./medplum.service";

type Medplum = ReturnType<typeof MedplumService.createMedplumClient>;

type Server = ReturnType<typeof startMedplumServer>;

const SYNTHETIC_PASSWORD = "synthetic-password";

const signInAs = (medplum: Medplum, patient: typeof eleanor) =>
  new AuthenticationService(medplum).signIn(
    readPatientEmail(patient),
    SYNTHETIC_PASSWORD,
  );

const signOut = (medplum: Medplum) =>
  new AuthenticationService(medplum).signOut();

const searchRecord = (medplum: Medplum, patient: typeof eleanor) =>
  medplum.search(RESOURCE_TYPE.PATIENT, `_id=${patient.id}`, {
    cache: "reload",
  });

const startServer = async () => {
  const server = startMedplumServer();
  await server.records.mock.withSeeding(async () => {
    await server.records.repo.createResource(eleanor, { assignedId: true });
    await server.records.repo.createResource(liam, { assignedId: true });
  });
  return { medplum: MedplumService.createMedplumClient(), server };
};

const startSignedIn = async () => {
  const portal = await startServer();
  await signInAs(portal.medplum, eleanor);
  return portal;
};

const signUpAsRiley = (medplum: Medplum) =>
  new AuthenticationService(medplum).signUp({
    ...SIGN_UP_DETAILS,
    email: readPatientEmail(riley),
  });

const holdRequest = async (
  server: Server,
  send: () => Promise<unknown>,
  shouldHold: (request: SentRequest) => boolean = () => true,
) => {
  server.holdRequests(shouldHold);
  const outcome = Promise.allSettled([send()]);
  await vi.waitFor(() => expect(server.heldRequests).toHaveLength(1));
  server.answerAtOnce();
  const [{ answer }] = server.heldRequests.splice(0);
  return { answer, outcome };
};

const expectSignedInAs = (medplum: Medplum, patient: typeof eleanor) => {
  expect(medplum.getProfile()).toMatchObject({ id: patient.id });
  expect(medplum.getAccessToken()).toBeDefined();
  expect(medplum.getActiveLogin()?.accessToken).toBe(medplum.getAccessToken());
};

const expectSignedOut = (medplum: Medplum) => {
  expect(medplum.getProfile()).toBeUndefined();
  expect(medplum.getAccessToken()).toBeUndefined();
  expect(medplum.getActiveLogin()).toBeUndefined();
};

describe("An answer that belongs to a session that has ended", () => {
  it("changes nothing when it is unauthorized", async () => {
    const { medplum, server } = await startSignedIn();
    const { answer, outcome } = await holdRequest(server, () =>
      searchRecord(medplum, eleanor),
    );
    await signOut(medplum);
    await signInAs(medplum, liam);

    answer(answerUnauthorized());
    const [{ status }] = await outcome;

    expect(status).toBe("rejected");
    expectSignedInAs(medplum, liam);
  });

  it("leaves no record of the earlier patient in the next patient's session", async () => {
    const { medplum, server } = await startSignedIn();
    const { answer, outcome } = await holdRequest(server, () =>
      searchRecord(medplum, eleanor),
    );
    await signOut(medplum);
    await signInAs(medplum, liam);

    answer();
    await outcome;

    expect(
      medplum.getCached(RESOURCE_TYPE.PATIENT, eleanor.id),
    ).toBeUndefined();
  });

  it("never makes the earlier patient the signed-in one, when it was asked for as the page opened", async () => {
    const { server } = await startSignedIn();
    server.holdRequests(() => true);
    const medplum = MedplumService.createMedplumClient();
    const outcome = Promise.allSettled([medplum.getProfileAsync()]);
    await vi.waitFor(() => expect(server.heldRequests).toHaveLength(1));
    server.answerAtOnce();
    medplum.clear();
    await signInAs(medplum, liam);

    server.heldRequests[0].answer();
    await outcome;

    expectSignedInAs(medplum, liam);
  });

  it.each(["signOut", "signOutWithTimeLimit"] as const)(
    "does not end the next session when it answers a slow %s",
    async (slowSignOut) => {
      const { medplum, server } = await startSignedIn();
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { answer, outcome } = await holdRequest(server, () =>
        new AuthenticationService(medplum)[slowSignOut](),
      );
      await new AuthenticationService(medplum).signOutWithTimeLimit();
      await signInAs(medplum, liam);

      answer();
      await outcome;

      expectSignedInAs(medplum, liam);
    },
  );

  it("is not asked for again with the earlier patient's token", async () => {
    const { medplum, server } = await startSignedIn();
    const accessToken = medplum.getAccessToken();
    const { answer, outcome } = await holdRequest(server, () =>
      searchRecord(medplum, eleanor),
    );
    answer(answerWith(503, {}));
    await signOut(medplum);
    await signInAs(medplum, liam);
    const requestCount = server.sentRequests.length;

    await outcome;

    expect(
      server.sentRequests
        .slice(requestCount)
        .filter((request) => request.accessToken === accessToken),
    ).toHaveLength(0);
    expectSignedInAs(medplum, liam);
  });
});

describe("An unauthorized answer to a request sent after sign-out", () => {
  it("lets the next patient's sign-in finish", async () => {
    const { medplum, server } = await startSignedIn();
    await signOut(medplum);
    const { answer, outcome } = await holdRequest(server, () =>
      signInAs(medplum, liam),
    );

    await expect(searchRecord(medplum, eleanor)).rejects.toThrow(
      OperationOutcomeError,
    );
    answer();
    await outcome;

    expectSignedInAs(medplum, liam);
  });
});

describe("An unauthorized answer to the current session", () => {
  it("ends the session, though other requests are open", async () => {
    const { medplum, server } = await startSignedIn();
    server.holdRequests(() => true);
    const outcomes = Promise.allSettled([
      searchRecord(medplum, eleanor),
      searchRecord(medplum, eleanor),
      searchRecord(medplum, eleanor),
    ]);
    await vi.waitFor(() => expect(server.heldRequests).toHaveLength(3));

    server.heldRequests[0].answer(answerUnauthorized());
    const statuses = (await outcomes).map(({ status }) => status);

    expect(statuses).toEqual(["rejected", "rejected", "rejected"]);
    expectSignedOut(medplum);
  });

  it("ends a session that was restored as the page opened", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { server } = await startSignedIn();
    server.holdRequests(() => true);
    const medplum = MedplumService.createMedplumClient();
    await vi.waitFor(() => expect(server.heldRequests).toHaveLength(1));

    server.heldRequests[0].answer(answerUnauthorized());

    await vi.waitFor(() => expectSignedOut(medplum));
  });

  it("does not end the session when its token was replaced while the request was open", async () => {
    const reload = watchPageReload();
    const { medplum, server } = await startSignedIn();
    const { answer, outcome } = await holdRequest(server, () =>
      searchRecord(medplum, eleanor),
    );
    medplum.setAccessToken(server.storeSession(eleanor).accessToken);

    answer(answerUnauthorized());
    const [{ status }] = await outcome;

    expect(status).toBe("rejected");
    expect(reload).not.toHaveBeenCalled();
    expectSignedInAs(medplum, eleanor);
  });
});

const isPath =
  (heldPath: string) =>
  ({ path }: SentRequest) =>
    path === heldPath;

describe("A sign-in that another one follows before it has finished", () => {
  const leaveUnfinished = async (
    start: (medplum: Medplum) => Promise<unknown>,
    path: string,
  ) => {
    const portal = await startServer();
    const { medplum, server } = portal;
    return {
      ...portal,
      ...(await holdRequest(server, () => start(medplum), isPath(path))),
    };
  };

  it.each([
    REQUEST_PATH.NEW_USER,
    REQUEST_PATH.NEW_PATIENT,
    REQUEST_PATH.TOKEN,
    REQUEST_PATH.PROFILE,
  ])(
    "never replaces the next patient's session, when a sign-up waits for %s",
    async (path) => {
      const { answer, medplum, outcome } = await leaveUnfinished(
        signUpAsRiley,
        path,
      );
      await signInAs(medplum, liam);

      answer();
      await outcome;

      expectSignedInAs(medplum, liam);
    },
  );

  it.each([REQUEST_PATH.LOGIN, REQUEST_PATH.TOKEN, REQUEST_PATH.PROFILE])(
    "never replaces the session of a patient who then signs up, when a sign-in waits for %s",
    async (path) => {
      const { answer, medplum, outcome } = await leaveUnfinished(
        (startedMedplum) => signInAs(startedMedplum, liam),
        path,
      );
      await signUpAsRiley(medplum);

      answer();
      await outcome;

      expectSignedInAs(medplum, riley);
    },
  );

  it("does not sign the next patient out when Medplum refuses it late", async () => {
    const { answer, medplum, outcome } = await leaveUnfinished(
      signUpAsRiley,
      REQUEST_PATH.TOKEN,
    );
    await signInAs(medplum, liam);

    answer(refuseToken("Invalid code"));
    await outcome;

    expectSignedInAs(medplum, liam);
  });

  it("never opens its session once the next patient has pressed the button", async () => {
    const { answer, medplum, outcome, server } = await leaveUnfinished(
      signUpAsRiley,
      REQUEST_PATH.TOKEN,
    );
    const nextSignIn = await holdRequest(server, () => signInAs(medplum, liam));

    answer();
    await outcome;

    expectSignedOut(medplum);
    nextSignIn.answer();
    await nextSignIn.outcome;
    expectSignedInAs(medplum, liam);
  });

  it("leaves no session behind when Medplum refuses the password of the next one", async () => {
    const { answer, medplum, outcome, server } = await leaveUnfinished(
      signUpAsRiley,
      REQUEST_PATH.PROFILE,
    );
    const nextSignIn = await holdRequest(server, () => signInAs(medplum, liam));

    nextSignIn.answer(answerWith(400, badRequest("Invalid password")));
    await nextSignIn.outcome;
    answer();
    await outcome;

    expectSignedOut(medplum);
  });

  it("lets the same patient sign in", async () => {
    const { answer, medplum, outcome } = await leaveUnfinished(
      signUpAsRiley,
      REQUEST_PATH.PROFILE,
    );

    await signInAs(medplum, riley);
    answer();
    await outcome;

    expectSignedInAs(medplum, riley);
  });
});

describe("A sign-in that Medplum refuses", () => {
  it("says why when the session itself is refused", async () => {
    const { medplum, server } = await startServer();
    const { answer, outcome } = await holdRequest(
      server,
      () => signInAs(medplum, liam),
      isPath(REQUEST_PATH.TOKEN),
    );

    answer(refuseToken("Synthetic reason"));

    expect(await outcome).toMatchObject([
      { reason: { message: "Failed to fetch tokens: Synthetic reason" } },
    ]);
    expectSignedOut(medplum);
  });

  it("says why when Medplum refuses the session after a failed first try", async () => {
    const { medplum, server } = await startServer();
    server.holdRequests(isPath(REQUEST_PATH.TOKEN));
    const outcome = Promise.allSettled([signInAs(medplum, liam)]);
    await vi.waitFor(() => expect(server.heldRequests).toHaveLength(1));

    server.heldRequests[0].answer(answerWith(503, {}));
    await vi.waitFor(() => expect(server.heldRequests).toHaveLength(2));
    server.heldRequests[1].answer(refuseToken("Synthetic reason"));

    expect(await outcome).toMatchObject([
      { reason: { message: "Failed to fetch tokens: Synthetic reason" } },
    ]);
    expectSignedOut(medplum);
  });

  it("leaves a session that another tab has started since", async () => {
    const { medplum, server } = await startServer();
    server.storeSession(eleanor);
    const { answer, outcome } = await holdRequest(server, () =>
      signInAs(medplum, liam),
    );

    answer(answerWith(400, badRequest("Invalid password")));
    await outcome;

    expect(medplum.getActiveLogin()?.profile).toEqual(createReference(eleanor));
  });
});

describe("An unauthorized answer in a tab that did not hear its session end", () => {
  let reload: ReturnType<typeof watchPageReload>;

  beforeEach(() => {
    reload = watchPageReload();
  });

  const openAnotherTab = async () => {
    const portal = await startSignedIn();
    const anotherTab = MedplumService.createMedplumClient();
    await anotherTab.getProfileAsync();
    expectSignedInAs(anotherTab, eleanor);
    await signOut(portal.medplum);
    return { ...portal, anotherTab };
  };

  it("loads that tab again, once and with no error before it, and leaves the next patient signed in", async () => {
    const { anotherTab, medplum, server } = await openAnotherTab();
    await signInAs(medplum, liam);
    const requestCount = server.sentRequests.length;
    const onSettled = vi.fn();

    const searchUntilSettled = async () => {
      await Promise.allSettled([searchRecord(anotherTab, eleanor)]);
      onSettled();
    };

    void Promise.all([
      searchUntilSettled(),
      searchUntilSettled(),
      searchUntilSettled(),
    ]);
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    await searchRecord(medplum, liam);

    expect(server.sentRequests).toHaveLength(requestCount + 4);
    expect(reload).toHaveBeenCalledOnce();
    expect(onSettled).not.toHaveBeenCalled();
    expectSignedInAs(medplum, liam);
  });

  it.each(["signOut", "signOutWithTimeLimit"] as const)(
    "signs everyone out when the patient there asked for it with %s",
    async (endSession) => {
      const { anotherTab, medplum } = await openAnotherTab();
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      await signInAs(medplum, liam);

      await new AuthenticationService(anotherTab)[endSession]();

      expectSignedOut(anotherTab);
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it("ends the session in that tab and lets the next patient's sign-in finish", async () => {
    const { anotherTab, medplum, server } = await openAnotherTab();
    const { answer, outcome } = await holdRequest(server, () =>
      signInAs(medplum, liam),
    );

    await expect(searchRecord(anotherTab, eleanor)).rejects.toThrow(
      OperationOutcomeError,
    );
    expect(anotherTab.getProfile()).toBeUndefined();
    expect(anotherTab.getAccessToken()).toBeUndefined();
    expect(reload).not.toHaveBeenCalled();
    answer();
    await outcome;

    expectSignedInAs(medplum, liam);
  });
});

describe("A request with a time limit of its own", () => {
  const sendWithSignal = (medplum: Medplum, signal: AbortSignal) =>
    medplum.post("synthetic-path", {}, undefined, { maxRetries: 0, signal });

  it("ends when its time is up, with the reason the limit gives", async () => {
    const { medplum, server } = await startSignedIn();
    const timeLimit = new AbortController();
    const reason = new DOMException("The time is up.", "TimeoutError");
    const { outcome } = await holdRequest(server, () =>
      sendWithSignal(medplum, timeLimit.signal),
    );

    timeLimit.abort(reason);

    expect(await outcome).toEqual([{ status: "rejected", reason }]);
    expectSignedInAs(medplum, eleanor);
  });

  it("ends at once when its time was up before it was sent", async () => {
    const { medplum } = await startSignedIn();
    const reason = new DOMException("The time is up.", "TimeoutError");

    await expect(
      sendWithSignal(medplum, AbortSignal.abort(reason)),
    ).rejects.toBe(reason);
  });

  it("ends when its session ends", async () => {
    const { medplum, server } = await startSignedIn();
    const { outcome } = await holdRequest(server, () =>
      sendWithSignal(medplum, new AbortController().signal),
    );

    medplum.clear();

    const [{ status }] = await outcome;
    expect(status).toBe("rejected");
  });
});
