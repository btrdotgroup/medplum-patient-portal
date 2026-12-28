import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

import { HEADING_FOCUS_STATE } from "../../constants/routes";
import { usePatientContext } from "../../contexts";
import { addRouteState } from "../../utilities";

const useClosedRecordFocus = () => {
  const { accountPatient, patientListState, selectedPatient } =
    usePatientContext();
  const { hash, search, state } = useLocation();
  const navigate = useNavigate();
  const shownRecordIdentifier = useRef(selectedPatient.id);
  const patients = patientListState.result;

  useEffect(() => {
    const lastRecordIdentifier = shownRecordIdentifier.current;
    shownRecordIdentifier.current = selectedPatient.id;
    const isLastRecordClosed = ![
      accountPatient,
      selectedPatient,
      ...(patients ?? []),
    ].some(({ id }) => id === lastRecordIdentifier);

    if (isLastRecordClosed && document.activeElement === document.body) {
      void navigate(
        { hash, search },
        { replace: true, state: addRouteState(state, HEADING_FOCUS_STATE) },
      );
    }
  }, [
    accountPatient,
    hash,
    navigate,
    patients,
    search,
    selectedPatient,
    state,
  ]);
};

export default useClosedRecordFocus;
