import {
  badRequest,
  ContentType,
  MedplumClient,
  OperationOutcomeError,
  type FetchLike,
} from "@medplum/core";
import { MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import { internalServerErrorResponse } from "../../test-medplum";
import {
  replaceUnexpectedFailureResponse,
  replaceUnexpectedFailureResponses,
} from "./failure-response";

const mockResponseWithBody = (status: number, body: unknown): Response =>
  ({
    status,
    statusText: "",
    headers: new Headers({ "content-type": ContentType.FHIR_JSON }),
    json: async () => body,
  }) as unknown as Response;

describe("replaceUnexpectedFailureResponse", () => {
  it.each([
    [
      "JSON that is not a FHIR OperationOutcome",
      JSON.stringify({ msg: "Internal Server Error" }),
      500,
      ContentType.JSON,
    ],
    ["plain text", "Bad gateway", 502, "text/plain"],
    [
      "an HTML page",
      "<html><body>502 Bad Gateway</body></html>",
      502,
      "text/html",
    ],
    ["an empty answer", "", 503, "text/plain"],
  ])(
    "replaces %s with the general message",
    async (_case, body, status, contentType) => {
      const replaced = await replaceUnexpectedFailureResponse(
        new Response(body, {
          status,
          headers: { "content-type": contentType },
        }),
      );

      expect(replaced.headers.get("content-type")).toBe(ContentType.FHIR_JSON);
      expect(await replaced.json()).toEqual(
        badRequest(constant.DEFAULT_ERROR_MESSAGE),
      );
    },
  );

  it("drops the original body headers when it replaces the answer", async () => {
    const replaced = await replaceUnexpectedFailureResponse(
      new Response("", {
        status: 503,
        headers: {
          "content-encoding": "gzip",
          "content-length": "0",
          "content-type": "text/plain",
        },
      }),
    );

    expect(replaced.headers.get("content-encoding")).toBeNull();
    expect(replaced.headers.get("content-length")).toBeNull();
    expect(await replaced.json()).toEqual(
      badRequest(constant.DEFAULT_ERROR_MESSAGE),
    );
  });

  it("keeps Medplum's own reason when the answer is an OperationOutcome", async () => {
    const outcome = badRequest("Email or password is invalid", "email");

    const replaced = await replaceUnexpectedFailureResponse(
      new Response(JSON.stringify(outcome), {
        status: 400,
        headers: { "content-type": ContentType.FHIR_JSON },
      }),
    );

    expect(await replaced.json()).toEqual(outcome);
  });

  it("keeps Medplum's own reason when a mock answer is an OperationOutcome object", async () => {
    const outcome = badRequest("Email already registered", "email");

    const replaced = await replaceUnexpectedFailureResponse(
      mockResponseWithBody(400, outcome),
    );

    expect(await replaced.json()).toEqual(outcome);
  });

  it("replaces an unreadable failure answer with the general message", async () => {
    const unreadable = {
      status: 502,
      statusText: "Bad Gateway",
      headers: new Headers({ "content-type": ContentType.JSON }),
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    } as unknown as Response;

    const replaced = await replaceUnexpectedFailureResponse(unreadable);

    expect(await replaced.json()).toEqual(
      badRequest(constant.DEFAULT_ERROR_MESSAGE),
    );
  });

  it("lets a canceled request through instead of replacing its answer", async () => {
    const aborted = Object.assign(new Error("The operation was aborted."), {
      name: "AbortError",
    });
    const canceled = {
      status: 400,
      statusText: "",
      headers: new Headers({ "content-type": ContentType.JSON }),
      json: async () => {
        throw aborted;
      },
    } as unknown as Response;

    await expect(replaceUnexpectedFailureResponse(canceled)).rejects.toBe(
      aborted,
    );
  });

  it("leaves a successful answer as it is", async () => {
    const response = new Response(
      JSON.stringify({ resourceType: RESOURCE_TYPE.PATIENT }),
      {
        status: 200,
        headers: { "content-type": ContentType.FHIR_JSON },
      },
    );

    expect(await replaceUnexpectedFailureResponse(response)).toBe(response);
  });
});

describe("replaceUnexpectedFailureResponses", () => {
  it("reads the answer once for every service that shares the client, keeping the general message and Medplum's own reasons", async () => {
    const fetch = vi.fn(async (url: string) =>
      url.endsWith("auth/login")
        ? internalServerErrorResponse()
        : new Response(
            JSON.stringify(badRequest("Email or password is invalid")),
            {
              status: 400,
              headers: { "content-type": ContentType.FHIR_JSON },
            },
          ),
    );
    const medplum = new MedplumClient({
      baseUrl: "https://medplum.example.test/",
      fetch,
    });

    replaceUnexpectedFailureResponses(medplum);
    replaceUnexpectedFailureResponses(medplum);

    await expect(
      medplum.post("auth/login", {}, undefined, { maxRetries: 0 }),
    ).rejects.toMatchObject({ message: constant.DEFAULT_ERROR_MESSAGE });
    await expect(
      medplum.post("auth/newuser", {}, undefined, { maxRetries: 0 }),
    ).rejects.toMatchObject({ message: "Email or password is invalid" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not wrap the same client twice", () => {
    const medplum = new MedplumClient({
      baseUrl: "https://medplum.example.test/",
      fetch: async () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": ContentType.JSON },
        }),
    });
    const clientWithFetch = medplum as unknown as { fetch: FetchLike };

    replaceUnexpectedFailureResponses(medplum);
    const wrappedFetch = clientWithFetch.fetch;
    replaceUnexpectedFailureResponses(medplum);

    expect(clientWithFetch.fetch).toBe(wrappedFetch);
  });

  it("leaves the token answer to the client, which reads the OAuth refusal itself", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: "invalid_grant",
            error_description: "Invalid login or password",
          }),
          {
            status: 400,
            headers: { "content-type": ContentType.JSON },
          },
        ),
    );
    const medplum = new MedplumClient({
      baseUrl: "https://medplum.example.test/",
      fetch,
    });
    replaceUnexpectedFailureResponses(medplum);

    await expect(medplum.processCode("synthetic-code")).rejects.toMatchObject({
      message: "Failed to fetch tokens: Invalid login or password",
    });
  });

  it("sends a refused request once when its answer cannot be read", async () => {
    const fetch = vi.fn(
      async () =>
        ({
          status: 400,
          statusText: "Bad Request",
          headers: new Headers({ "content-type": ContentType.FHIR_JSON }),
          json: async () => {
            throw new TypeError("The answer was cut off");
          },
        }) as unknown as Response,
    );
    const medplum = new MedplumClient({
      baseUrl: "https://medplum.example.test/",
      fetch,
    });
    replaceUnexpectedFailureResponses(medplum);

    await expect(
      medplum.post("auth/login", {}, undefined, { maxRetries: 3 }),
    ).rejects.toMatchObject({ message: constant.DEFAULT_ERROR_MESSAGE });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shows the general message for a refusal the client would otherwise read from a non-OperationOutcome answer", async () => {
    const medplum = new MockClient({
      profile: null,
      fetch: async () => internalServerErrorResponse(),
    });
    replaceUnexpectedFailureResponses(medplum);

    let failure: unknown;
    try {
      await medplum.startLogin(
        {
          email: "patient@example.com",
          password: "password",
          projectId: "test-project",
          resourceType: RESOURCE_TYPE.PATIENT,
        },
        { maxRetries: 0 },
      );
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(OperationOutcomeError);
    expect((failure as OperationOutcomeError).outcome).toEqual(
      badRequest(constant.DEFAULT_ERROR_MESSAGE),
    );
  });
});
