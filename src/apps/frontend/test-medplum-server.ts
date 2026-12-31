import {
  allOk,
  badRequest,
  ContentType,
  createReference,
  unauthorized,
  type LoginState,
  type WithId,
} from "@medplum/core";
import type { Patient } from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { onTestFinished, vi } from "vitest";

import { configuration } from "./configuration";
import constant from "./constants";
import { RESOURCE_TYPE } from "./constants/fhir";
import { createPatient } from "./test-medplum";
import { createMedplumAccessToken } from "./test-sign-in";

const HOUR_IN_SECONDS = 60 * 60;

const ACTIVE_LOGIN_STORAGE_KEY = `${constant.MEDPLUM_STORAGE_PREFIX}${constant.MEDPLUM_ACTIVE_LOGIN_STORAGE_KEY}`;

const PROJECT = { reference: `${RESOURCE_TYPE.PROJECT}/synthetic-project` };

export const REQUEST_PATH = {
  LOGIN: "/auth/login",
  LOGOUT: "/oauth2/logout",
  NEW_PATIENT: "/auth/newpatient",
  NEW_USER: "/auth/newuser",
  PROFILE: "/auth/me",
  SET_PASSWORD: "/auth/setpassword",
  TOKEN: "/oauth2/token",
} as const;

export interface SentRequest {
  accessToken: string | undefined;
  options: RequestInit;
  path: string;
}

interface HeldRequest extends SentRequest {
  answer: (response?: Response) => void;
}

export const eleanor = createPatient("synthetic-eleanor", [
  { given: ["Eleanor"], family: "Walsh" },
]);

export const liam = createPatient("synthetic-liam", [
  { given: ["Liam"], family: "Carter" },
]);

export const riley = createPatient("synthetic-riley", [
  { given: ["Riley"], family: "Synthetic" },
]);

const PATIENTS = [eleanor, liam, riley];

export const readPatientEmail = ({ id }: WithId<Patient>) =>
  `${id}@example.com`;

export const answerWith = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": ContentType.JSON },
  });

export const answerUnauthorized = () => answerWith(401, unauthorized);

export const refuseToken = (reason: string) =>
  answerWith(400, {
    error: "invalid_request",
    error_description: reason,
  });

const createSessions = () => {
  const patientsByAccessToken = new Map<string, WithId<Patient>>();
  let startedSessionCount = 0;
  return {
    createSession: (patient: WithId<Patient>): LoginState => {
      startedSessionCount += 1;
      const accessToken = createMedplumAccessToken(
        HOUR_IN_SECONDS,
        `synthetic-login-${startedSessionCount}`,
        vi.getRealSystemTime(),
      );
      patientsByAccessToken.set(accessToken, patient);
      return {
        accessToken,
        refreshToken: "",
        profile: createReference(patient),
        project: PROJECT,
      };
    },
    endSession: (accessToken: string) =>
      patientsByAccessToken.delete(accessToken),
    findPatient: (accessToken: string) =>
      patientsByAccessToken.get(accessToken),
  };
};

type Sessions = ReturnType<typeof createSessions>;

const answerToken = (
  { createSession }: Sessions,
  body: URLSearchParams,
): Response => {
  const patient = PATIENTS.find(({ id }) => id === body.get("code"));
  if (!patient || !body.has("code_verifier")) {
    return refuseToken(patient ? "Missing code verifier" : "Invalid code");
  }
  const { accessToken, profile, project } = createSession(patient);
  return answerWith(200, { access_token: accessToken, profile, project });
};

const answerLogin = (body: string): Response => {
  const { email, login } = JSON.parse(body) as Record<string, string>;
  const identifier =
    login ??
    PATIENTS.find((patient) => readPatientEmail(patient) === email)?.id;
  return identifier
    ? answerWith(200, { login: identifier, code: identifier })
    : answerWith(400, badRequest("User not found"));
};

const answerSessionRequest = (
  sessions: Sessions,
  { accessToken = "", options, path }: SentRequest,
): Response | undefined => {
  const profile = sessions.findPatient(accessToken);
  const body = String(options.body);
  switch (path) {
    case REQUEST_PATH.LOGIN:
    case REQUEST_PATH.NEW_USER:
    case REQUEST_PATH.NEW_PATIENT:
      return answerLogin(body);
    case REQUEST_PATH.TOKEN:
      return answerToken(sessions, new URLSearchParams(body));
  }
  if (!profile) {
    return answerUnauthorized();
  }
  switch (path) {
    case REQUEST_PATH.PROFILE:
      return answerWith(200, { profile, project: PROJECT });
    case REQUEST_PATH.LOGOUT:
      sessions.endSession(accessToken);
      return answerWith(200, allOk);
  }
  return undefined;
};

const failOnAbort = (signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => {
    const fail = () => reject(signal.reason as Error);
    if (signal.aborted) {
      fail();
    } else {
      signal.addEventListener("abort", fail);
    }
  });

const receive = async (
  answer: Promise<Response>,
  { signal }: RequestInit,
): Promise<Response> => {
  if (!signal) {
    return answer;
  }
  const response = await Promise.race([answer, failOnAbort(signal)]);
  const readBody = response.json.bind(response);
  return Object.assign(response, {
    json: async () => {
      signal.throwIfAborted();
      return readBody();
    },
  });
};

const createRequestHolder = () => {
  const heldRequests: HeldRequest[] = [];
  let isHeld: (request: SentRequest) => boolean = () => false;
  return {
    answerAtOnce: () => {
      isHeld = () => false;
    },
    heldRequests,
    holdRequests: (shouldHold: (request: SentRequest) => boolean) => {
      isHeld = shouldHold;
    },
    holdAnswer: async (request: SentRequest, answer: Promise<Response>) =>
      isHeld(request)
        ? new Promise<Response>((resolve) =>
            heldRequests.push({
              ...request,
              answer: (response) => resolve(response ?? answer),
            }),
          )
        : answer,
  };
};

const readRequest = (url: string, options: RequestInit): SentRequest => ({
  accessToken: new Headers(options.headers)
    .get("Authorization")
    ?.replace("Bearer ", ""),
  options,
  path: new URL(url).pathname,
});

export const startMedplumServer = () => {
  const records = new MockClient({
    baseUrl: configuration.medplumServerAddress,
    profile: null,
  });
  const sessions = createSessions();
  const { holdAnswer, ...holder } = createRequestHolder();
  const sentRequests: SentRequest[] = [];

  const answerRequest = async (url: string, request: SentRequest) =>
    answerSessionRequest(sessions, request) ??
    ((await records.client.mockFetch(url, request.options)) as Response);

  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const request = readRequest(url, options);
    sentRequests.push(request);
    return receive(holdAnswer(request, answerRequest(url, request)), options);
  });
  onTestFinished(() => void vi.unstubAllGlobals());

  return {
    ...holder,
    records,
    sentRequests,
    storeSession: (patient: WithId<Patient>): LoginState => {
      const session = sessions.createSession(patient);
      localStorage.setItem(ACTIVE_LOGIN_STORAGE_KEY, JSON.stringify(session));
      return session;
    },
  };
};
