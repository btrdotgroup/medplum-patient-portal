import constant from "../constants";
import type { LoadStatusPart } from "../types";

interface LoadStatusParameters {
  areaName: string;
  hasOtherParts: boolean;
  isErrorShown?: boolean;
  parts: LoadStatusPart[];
}

const partTitleList = new Intl.ListFormat(constant.LOCALE);

const listTitles = (parts: LoadStatusPart[]): string =>
  partTitleList.format(parts.map(({ title }) => title));

export const describeLoading = (areaName: string): string =>
  `${areaName} is loading.`;

export const describeLoadStatus = ({
  areaName,
  hasOtherParts,
  isErrorShown = false,
  parts,
}: LoadStatusParameters): string => {
  const failedParts = parts.filter(({ hasFailed }) => hasFailed);
  const outdatedParts = parts.filter(({ isOutdated }) => isOutdated);
  if (parts.some(({ isAwaitingAnswer }) => isAwaitingAnswer)) {
    return isErrorShown || failedParts.length > 0
      ? ""
      : describeLoading(areaName);
  }
  if (!hasOtherParts && failedParts.length === parts.length) {
    return `${areaName} could not load.`;
  }
  const failures = [
    failedParts.length > 0 ? `could not load ${listTitles(failedParts)}` : "",
    outdatedParts.length > 0
      ? `could not update ${listTitles(outdatedParts)}`
      : "",
  ].filter(Boolean);
  return failures.length > 0
    ? `${areaName} ${failures.join(", and ")}.`
    : `${areaName} has loaded.`;
};
