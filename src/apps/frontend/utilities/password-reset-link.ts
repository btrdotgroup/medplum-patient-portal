import routes from "../constants/routes";
import type { Nullable, PasswordResetLink } from "../types";

const LINK_PARAMETER = {
  REQUEST: "request",
  SECRET: "secret",
} as const;

export const buildPasswordResetAddress = (
  portalAddress: string,
  { identifier, secret }: PasswordResetLink,
): string => {
  const address = new URL(routes.RESET_PASSWORD, portalAddress);
  address.hash = new URLSearchParams({
    [LINK_PARAMETER.REQUEST]: identifier,
    [LINK_PARAMETER.SECRET]: secret,
  }).toString();
  return address.href;
};

export const readPasswordResetLink = (
  hash: string,
): Nullable<PasswordResetLink> => {
  const parameters = new URLSearchParams(hash.replace(/^#/, ""));
  const identifier = parameters.get(LINK_PARAMETER.REQUEST);
  const secret = parameters.get(LINK_PARAMETER.SECRET);
  return identifier && secret ? { identifier, secret } : null;
};
