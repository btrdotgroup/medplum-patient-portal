export const collectFailures = async (
  requests: Promise<unknown>[],
): Promise<unknown[]> =>
  (await Promise.allSettled(requests)).flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
