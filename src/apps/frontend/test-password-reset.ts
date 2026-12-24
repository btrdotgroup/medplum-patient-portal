import { allOk, badRequest, OperationOutcomeError } from "@medplum/core";
import type { MockClient } from "@medplum/mock";
import { vi } from "vitest";

import routes from "./constants/routes";

export const PASSWORD_RESET_LINK = {
  identifier: "0b0cbd86-6e6b-4bb3-8f7c-2a5f2f6d9a11",
  secret: "synthetic-secret-1",
};

export const buildLinkPath = ({ identifier, secret } = PASSWORD_RESET_LINK) =>
  `${routes.RESET_PASSWORD}#request=${identifier}&secret=${secret}`;

export const refuse = (reason: string, field?: string) =>
  new OperationOutcomeError(badRequest(reason, field));

export const answerPosts = (medplum: MockClient) =>
  vi.spyOn(medplum, "post").mockResolvedValue(allOk);
