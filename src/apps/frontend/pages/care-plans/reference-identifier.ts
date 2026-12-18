import { tryParseReference } from "@medplum/core";
import type { Reference } from "@medplum/fhirtypes";

import {
  CONTAINED_REFERENCE_PREFIX,
  REFERENCE_SEGMENT_SEPARATOR,
} from "../../constants/fhir";

const isContained = ({ reference }: Reference): boolean =>
  reference?.startsWith(CONTAINED_REFERENCE_PREFIX) ?? false;

export const identifyReference = (
  reference: Reference,
  name: string,
): string => {
  const parsedReference = tryParseReference(reference);
  if (parsedReference) {
    return parsedReference.join(REFERENCE_SEGMENT_SEPARATOR);
  }
  return reference.reference && !isContained(reference)
    ? reference.reference
    : name;
};
