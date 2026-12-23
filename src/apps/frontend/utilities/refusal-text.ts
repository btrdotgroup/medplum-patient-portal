import {
  OperationOutcomeError,
  operationOutcomeIssueToString,
} from "@medplum/core";
import type { OperationOutcomeIssue } from "@medplum/fhirtypes";

import constant from "../constants";
import type { AsynchronousOperationError } from "../types";

const findIssues = (
  error: AsynchronousOperationError,
): OperationOutcomeIssue[] =>
  error.cause instanceof OperationOutcomeError
    ? (error.cause.outcome.issue ?? [])
    : [];

export const describeFieldRefusal = (
  error: AsynchronousOperationError,
  field: string,
): string => {
  const reasons = findIssues(error)
    .filter((issue) => issue.expression?.[0] === field)
    .map(
      (issue) =>
        issue.details?.text ??
        issue.diagnostics ??
        constant.DEFAULT_ERROR_MESSAGE,
    );
  return [...new Set(reasons)].join(" ");
};

export const describeOtherRefusals = (
  error: AsynchronousOperationError,
  fields: readonly string[],
): string | undefined => {
  const issues = findIssues(error);
  const otherIssues = issues.filter(
    (issue) => !fields.some((field) => field === issue.expression?.[0]),
  );
  if (otherIssues.length > 0) {
    return otherIssues.map(operationOutcomeIssueToString).join("; ");
  }
  return issues.length === 0 ? error.message : undefined;
};
