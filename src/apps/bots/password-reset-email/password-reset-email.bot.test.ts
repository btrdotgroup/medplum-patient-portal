import {
  allOk,
  ContentType,
  createReference,
  resourceMatchesSubscriptionCriteria,
  type BackgroundJobInteraction,
  type BotEvent,
  type ProfileResource,
  type WithId,
} from "@medplum/core";
import type {
  ProjectMembership,
  Subscription,
  User,
  UserSecurityRequest,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { describe, expect, it, vi } from "vitest";

import {
  RESOURCE_TYPE,
  SUBSCRIPTION_INTERACTION,
  USER_SECURITY_REQUEST_TYPE,
} from "../../frontend/constants/fhir";
import { readPasswordResetLink } from "../../frontend/utilities/password-reset-link";
import { handler } from "./password-reset-email.bot";
import subscription from "./password-reset-email.subscription.json";

const PORTAL_ADDRESS = "https://portal.example.com";
const EMAIL = "riley@example.com";
const PROJECT = createReference({
  resourceType: RESOURCE_TYPE.PROJECT,
  id: "synthetic-project",
});

const createAccount = async (
  medplum: MockClient,
  profileType: ProfileResource["resourceType"],
  { active, email = EMAIL }: { active?: boolean; email?: string } = {},
) => {
  const user = await medplum.createResource<User>({
    resourceType: RESOURCE_TYPE.USER,
    email,
    firstName: "Riley",
    lastName: "Synthetic",
    project: PROJECT,
  });
  const profile = await medplum.createResource<ProfileResource>({
    resourceType: profileType,
    name: [{ given: ["Riley"], family: "Synthetic" }],
  } as ProfileResource);
  await medplum.createResource<ProjectMembership>({
    resourceType: RESOURCE_TYPE.PROJECT_MEMBERSHIP,
    project: PROJECT,
    user: createReference(user),
    profile: createReference(profile),
    active,
  });
  return user;
};

const createSecurityRequest = (
  user: WithId<User>,
  type: UserSecurityRequest["type"],
): WithId<UserSecurityRequest> => ({
  resourceType: RESOURCE_TYPE.USER_SECURITY_REQUEST,
  id: "synthetic-request",
  type,
  user: createReference(user),
  secret: "synthetic-secret",
});

const createEvent = (
  input: WithId<UserSecurityRequest>,
  secrets: BotEvent["secrets"] = {
    portalAddress: { name: "portalAddress", valueString: PORTAL_ADDRESS },
  },
): BotEvent<WithId<UserSecurityRequest>> => ({
  bot: { display: "Password reset email" },
  contentType: ContentType.FHIR_JSON,
  input,
  secrets,
});

const setUp = async (active?: boolean) => {
  const medplum = new MockClient();
  const sendEmail = vi.spyOn(medplum, "sendEmail").mockResolvedValue(allOk);
  const user = await createAccount(medplum, RESOURCE_TYPE.PATIENT, {
    active,
  });
  return { medplum, sendEmail, user };
};

describe("password reset email Bot", () => {
  it.each([undefined, true])(
    "emails the patient one link to the portal, with the request's identifier and secret, when their membership's active is %s",
    async (active) => {
      const { medplum, sendEmail, user } = await setUp(active);

      await handler(
        medplum,
        createEvent(
          createSecurityRequest(user, USER_SECURITY_REQUEST_TYPE.RESET),
        ),
      );

      expect(sendEmail).toHaveBeenCalledOnce();
      const [{ subject, text, to }] = sendEmail.mock.calls[0];
      expect(to).toBe(EMAIL);
      expect(subject).toBe("Choose a new password for Patient portal");
      const addresses = String(text)
        .split(/\s+/)
        .filter((word) => word.startsWith("http"));
      expect(addresses).toHaveLength(1);
      const { hash, origin, pathname } = new URL(addresses[0]);
      expect(`${origin}${pathname}`).toBe(`${PORTAL_ADDRESS}/reset-password`);
      expect(readPasswordResetLink(hash)).toEqual({
        identifier: "synthetic-request",
        secret: "synthetic-secret",
      });
    },
  );

  it.each([
    USER_SECURITY_REQUEST_TYPE.INVITE,
    USER_SECURITY_REQUEST_TYPE.VERIFY_EMAIL,
    undefined,
  ])("sends nothing for a request of the type %s", async (type) => {
    const { medplum, sendEmail, user } = await setUp();

    await handler(medplum, createEvent(createSecurityRequest(user, type)));

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["is not a patient's", RESOURCE_TYPE.PRACTITIONER, undefined],
    ["was turned off", RESOURCE_TYPE.PATIENT, false],
  ])(
    "sends nothing to an account that %s, which the portal could not sign in, though another patient has one",
    async (_case, profileType, active) => {
      const medplum = new MockClient();
      const sendEmail = vi.spyOn(medplum, "sendEmail").mockResolvedValue(allOk);
      await createAccount(medplum, RESOURCE_TYPE.PATIENT, {
        email: "quinn@example.com",
      });
      const user = await createAccount(medplum, profileType, { active });

      await handler(
        medplum,
        createEvent(
          createSecurityRequest(user, USER_SECURITY_REQUEST_TYPE.RESET),
        ),
      );

      expect(sendEmail).not.toHaveBeenCalled();
    },
  );

  it("fails, naming the setting but not the link's secret, when the project does not say where the portal is", async () => {
    const { medplum, sendEmail, user } = await setUp();

    await expect(
      handler(
        medplum,
        createEvent(
          createSecurityRequest(user, USER_SECURITY_REQUEST_TYPE.RESET),
          {},
        ),
      ),
    ).rejects.toThrow(/^The project has no secret named portalAddress$/);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("fails when Medplum refuses to send the email", async () => {
    const { medplum, sendEmail, user } = await setUp();
    sendEmail.mockRejectedValue(new Error("Email feature is not enabled"));

    await expect(
      handler(
        medplum,
        createEvent(
          createSecurityRequest(user, USER_SECURITY_REQUEST_TYPE.RESET),
        ),
      ),
    ).rejects.toThrow("Email feature is not enabled");
  });
});

describe("password reset email subscription", () => {
  const isNotified = (
    type: UserSecurityRequest["type"],
    interaction: BackgroundJobInteraction,
  ) =>
    resourceMatchesSubscriptionCriteria({
      resource: createSecurityRequest(
        {
          resourceType: RESOURCE_TYPE.USER,
          id: "synthetic-user",
        } as WithId<User>,
        type,
      ),
      subscription: subscription as Subscription,
      context: { interaction },
      getPreviousResource: async () => undefined,
    });

  it.each([
    [USER_SECURITY_REQUEST_TYPE.RESET, SUBSCRIPTION_INTERACTION.CREATE, true],
    [USER_SECURITY_REQUEST_TYPE.RESET, SUBSCRIPTION_INTERACTION.UPDATE, false],
    [USER_SECURITY_REQUEST_TYPE.RESET, SUBSCRIPTION_INTERACTION.DELETE, false],
    [USER_SECURITY_REQUEST_TYPE.INVITE, SUBSCRIPTION_INTERACTION.CREATE, false],
    [
      USER_SECURITY_REQUEST_TYPE.VERIFY_EMAIL,
      SUBSCRIPTION_INTERACTION.CREATE,
      false,
    ],
  ])(
    "runs the Bot for a request of the type %s on %s: %s",
    async (type, interaction, expected) => {
      expect(await isNotified(type, interaction)).toBe(expected);
    },
  );
});
