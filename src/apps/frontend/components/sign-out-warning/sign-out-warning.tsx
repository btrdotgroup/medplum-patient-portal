import {
  Modal,
  ModalBody,
  ModalButton,
  ModalFooter,
  ModalHeader,
  ROLE,
} from "baseui/modal";
import { ParagraphSmall } from "baseui/typography";
import { useId, type FC } from "react";

import constant from "../../constants";
import { useAuthenticationContext, useInactivityContext } from "../../contexts";
import { describeMinutes } from "../../utilities";

const SignOutWarning: FC = () => {
  const { isUserAuthenticated } = useAuthenticationContext();
  const { isSignOutWarningOpen, staySignedIn } = useInactivityContext();
  const titleIdentifier = useId();
  const textIdentifier = useId();

  if (!isUserAuthenticated) {
    return null;
  }

  return (
    <Modal
      isOpen={isSignOutWarningOpen}
      onClose={staySignedIn}
      role={ROLE.alertdialog}
      overrides={{
        Dialog: {
          props: {
            "aria-labelledby": titleIdentifier,
            "aria-describedby": textIdentifier,
            "data-testid": "sign-out-warning",
          },
        },
      }}
    >
      <ModalHeader id={titleIdentifier}>
        You will be signed out soon
      </ModalHeader>
      <ModalBody>
        <ParagraphSmall id={textIdentifier} marginTop="0">
          To keep your health record private, the portal signs you out after{" "}
          {describeMinutes(constant.INACTIVITY_SIGN_OUT_MINUTES)} without
          activity. You will be signed out within{" "}
          {describeMinutes(constant.INACTIVITY_WARNING_MINUTES)}.
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton onClick={staySignedIn} data-testid="stay-signed-in">
          Stay signed in
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default SignOutWarning;
