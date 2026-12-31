import { usePatientContext } from "../../contexts";
import useChoosePatient from "./choose-patient.hook";
import useFocusOnListError from "./focus-on-list-error.hook";
import usePatientListRetry from "./patient-list-retry.hook";
import usePatientOptions from "./patient-options.hook";

const usePatientSwitcher = () => {
  const { listPatients } = usePatientContext();
  const { patientListError, patients, ...patientOptions } = usePatientOptions();
  const choosePatient = useChoosePatient(patients);
  const {
    isRetrying,
    retryFailures,
    retryPatientList,
    switcherControlReference,
  } = usePatientListRetry(listPatients);
  const { retryButtonReference, trackSwitcherBlur, trackSwitcherFocus } =
    useFocusOnListError(
      !patientOptions.hasPatientList &&
        (patientOptions.hasPatientListFailed || isRetrying),
    );

  return {
    ...patientOptions,
    choosePatient,
    hasFailedAgain: retryFailures.includes(patientListError),
    isRetrying,
    retryButtonReference,
    retryPatientList,
    switcherControlReference,
    trackSwitcherBlur,
    trackSwitcherFocus,
  };
};

export default usePatientSwitcher;
