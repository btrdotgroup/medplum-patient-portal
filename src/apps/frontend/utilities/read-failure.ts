import type { AsynchronousResultState, Fact } from "../types";

export const describeReadFailure = ({
  error,
  hasAnswer,
}: Pick<AsynchronousResultState<unknown>, "error" | "hasAnswer">): Pick<
  Fact,
  "hasFailed" | "isOutdated"
> => ({
  hasFailed: error !== null && !hasAnswer,
  isOutdated: error !== null && hasAnswer,
});
