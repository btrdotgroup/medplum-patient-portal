import constant from "../constants";
import type { LoadStatusPart } from "../types";

interface LoadStatusParameters {
  areaName: string;
  hasOtherParts: boolean;
  isErrorShown?: boolean;
  parts: LoadStatusPart[];
}

const partTitleList = new Intl.ListFormat(constant.LOCALE);

export const describeLoading = (areaName: string): string =>
  `${areaName} is loading.`;

export const describeLoadStatus = ({
  areaName,
  hasOtherParts,
  isErrorShown = false,
  parts,
}: LoadStatusParameters): string => {
  const failedTitles = parts
    .filter(({ hasFailed }) => hasFailed)
    .map(({ title }) => title);
  if (parts.some(({ isAwaitingAnswer }) => isAwaitingAnswer)) {
    return isErrorShown || failedTitles.length > 0
      ? ""
      : describeLoading(areaName);
  }
  if (failedTitles.length === 0) {
    return `${areaName} has loaded.`;
  }
  const hasEveryPartFailed =
    !hasOtherParts && failedTitles.length === parts.length;
  return hasEveryPartFailed
    ? `${areaName} could not load.`
    : `${areaName} could not load ${partTitleList.format(failedTitles)}.`;
};
