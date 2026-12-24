import {
  formatSearchQuery,
  getReferenceString,
  Operator,
  type BotEvent,
  type MedplumClient,
  type SearchRequest,
  type WithId,
} from "@medplum/core";
import type {
  ProjectMembership,
  User,
  UserSecurityRequest,
} from "@medplum/fhirtypes";

import {
  RESOURCE_TYPE,
  SEARCH_PARAMETER,
  USER_SECURITY_REQUEST_TYPE,
} from "../../frontend/constants/fhir";
import { buildPasswordResetAddress } from "../../frontend/utilities/password-reset-link";

const PORTAL_ADDRESS_SECRET = "portalAddress";

const SUBJECT = "Choose a new password for Patient portal";

const canSignInAsPatient = async (
  medplum: MedplumClient,
  user: WithId<User>,
): Promise<boolean> => {
  const searchRequest: SearchRequest<ProjectMembership> = {
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    filters: [
      {
        code: SEARCH_PARAMETER.USER,
        operator: Operator.EQUALS,
        value: getReferenceString(user),
      },
      {
        code: SEARCH_PARAMETER.PROFILE_TYPE,
        operator: Operator.EQUALS,
        value: RESOURCE_TYPE.PATIENT,
      },
      {
        code: SEARCH_PARAMETER.ACTIVE,
        operator: Operator.NOT,
        value: "false",
      },
    ],
  };
  const membership = await medplum.searchOne(
    searchRequest.resourceType,
    formatSearchQuery(searchRequest),
  );
  return membership !== undefined;
};

const writeEmail = (passwordResetAddress: string): string =>
  [
    "Someone asked to reset the password of the Patient portal account with this email.",
    "",
    "To choose a new password, open this link:",
    "",
    passwordResetAddress,
    "",
    "The link works once, for one hour, and a newer link replaces it.",
    "",
    "If you did not ask for this, ignore this email. Your password stays the same.",
    "",
  ].join("\n");

export const handler = async (
  medplum: MedplumClient,
  {
    input: { id, secret, type, user: userReference },
    secrets,
  }: BotEvent<WithId<UserSecurityRequest>>,
): Promise<void> => {
  if (type !== USER_SECURITY_REQUEST_TYPE.RESET) {
    return;
  }
  const portalAddress = secrets[PORTAL_ADDRESS_SECRET]?.valueString;
  if (!portalAddress) {
    throw new Error(`The project has no secret named ${PORTAL_ADDRESS_SECRET}`);
  }
  const user = await medplum.readReference(userReference);
  if (!(await canSignInAsPatient(medplum, user))) {
    return;
  }
  await medplum.sendEmail({
    to: user.email,
    subject: SUBJECT,
    text: writeEmail(
      buildPasswordResetAddress(portalAddress, { identifier: id, secret }),
    ),
  });
};
