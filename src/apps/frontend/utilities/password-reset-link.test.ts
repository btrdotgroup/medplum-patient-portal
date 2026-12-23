import { describe, expect, it } from "vitest";

import { PASSWORD_RESET_LINK } from "../test-password-reset";
import {
  buildPasswordResetAddress,
  readPasswordResetLink,
} from "./password-reset-link";

describe("buildPasswordResetAddress", () => {
  it("keeps the secret out of everything a browser sends to a server", () => {
    const address = new URL(
      buildPasswordResetAddress(
        "https://portal.example.com",
        PASSWORD_RESET_LINK,
      ),
    );

    expect(address.origin + address.pathname + address.search).toBe(
      "https://portal.example.com/reset-password",
    );
    expect(address.hash).toContain(PASSWORD_RESET_LINK.secret);
  });

  it("builds the same address whether or not the portal's ends with a slash", () => {
    expect(
      buildPasswordResetAddress(
        "https://portal.example.com/",
        PASSWORD_RESET_LINK,
      ),
    ).toBe(
      buildPasswordResetAddress(
        "https://portal.example.com",
        PASSWORD_RESET_LINK,
      ),
    );
  });
});

describe("readPasswordResetLink", () => {
  it.each([PASSWORD_RESET_LINK.secret, "a+b/c=&d #é"])(
    "reads back the link the email holds, with the secret %s",
    (secret) => {
      const link = { ...PASSWORD_RESET_LINK, secret };
      const { hash } = new URL(
        buildPasswordResetAddress("https://portal.example.com", link),
      );

      expect(readPasswordResetLink(hash)).toEqual(link);
    },
  );

  it.each([
    "",
    "#",
    "#request=synthetic-request",
    "#secret=synthetic-secret",
    "#request=&secret=synthetic-secret",
    "#request=synthetic-request&secret=",
  ])("reads no link from %j", (hash) => {
    expect(readPasswordResetLink(hash)).toBeNull();
  });
});
