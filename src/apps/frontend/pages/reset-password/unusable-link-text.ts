import {
  PASSWORD_RESET_LINK_PROBLEM,
  type PasswordResetLinkProblem,
} from "../../constants/password-reset";

interface UnusableLinkText {
  description: string;
  title: string;
}

export const UNUSABLE_LINK_TEXT: Record<
  PasswordResetLinkProblem,
  UnusableLinkText
> = {
  [PASSWORD_RESET_LINK_PROBLEM.EXPIRED]: {
    title: "This link has expired",
    description: "A link to choose a new password works for one hour.",
  },
  [PASSWORD_RESET_LINK_PROBLEM.INCORRECT]: {
    title: "This link does not work",
    description:
      "Part of the link may be missing. Open the link in your email again, or send a new one.",
  },
  [PASSWORD_RESET_LINK_PROBLEM.MISSING]: {
    title: "Open the link in your email",
    description:
      "To choose a new password, open the link in your email, or send a new one. After you reload this page, you need to open the link again.",
  },
  [PASSWORD_RESET_LINK_PROBLEM.USED]: {
    title: "This link was already used or replaced",
    description:
      "A link works once, and a newer link replaces it. If you have just chosen a new password, sign in with it.",
  },
};
