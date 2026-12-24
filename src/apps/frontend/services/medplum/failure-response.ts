import {
  badRequest,
  isOperationOutcome,
  type FetchLike,
  type MedplumClient,
} from "@medplum/core";
import type { OperationOutcome } from "@medplum/fhirtypes";

import constant from "../../constants";

const GENERAL_FAILURE_OUTCOME = badRequest(constant.DEFAULT_ERROR_MESSAGE);

const clientsWithReplacedFailures = new WeakSet<MedplumClient>();

interface MedplumClientWithFetch {
  fetch: FetchLike;
}

const readOperationOutcome = (body: unknown): OperationOutcome | undefined => {
  if (isOperationOutcome(body)) {
    return body;
  }
  if (typeof body !== "string") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(body);
    return isOperationOutcome(parsed) ? parsed : undefined;
  } catch {
    // A failure outside Medplum, such as a proxy, can answer with something other than JSON.
    return undefined;
  }
};

const buildFailureHeaders = (headers: Headers): Headers => {
  const replacedHeaders = new Headers(headers);
  replacedHeaders.delete("content-encoding");
  replacedHeaders.delete("content-length");
  replacedHeaders.set("content-type", "application/fhir+json");
  return replacedHeaders;
};

export const replaceUnexpectedFailureResponse = async (
  response: Response,
): Promise<Response> => {
  if (response.status < 400) {
    return response;
  }
  const outcome = readOperationOutcome(await response.text());
  return new Response(JSON.stringify(outcome ?? GENERAL_FAILURE_OUTCOME), {
    status: response.status,
    statusText: response.statusText,
    headers: buildFailureHeaders(response.headers),
  });
};

export const replaceUnexpectedFailureResponses = (
  medplumClient: MedplumClient,
): void => {
  if (clientsWithReplacedFailures.has(medplumClient)) {
    return;
  }
  clientsWithReplacedFailures.add(medplumClient);
  // Medplum's client keeps its fetch function private and has no setter.
  const clientWithFetch = medplumClient as unknown as MedplumClientWithFetch;
  const fetchFromMedplum = clientWithFetch.fetch.bind(medplumClient);
  const tokenUrl = medplumClient.getTokenUrl();
  clientWithFetch.fetch = async (url, options) =>
    url === tokenUrl
      ? fetchFromMedplum(url, options)
      : replaceUnexpectedFailureResponse(await fetchFromMedplum(url, options));
};
