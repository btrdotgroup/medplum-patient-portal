import { useEffect, useState } from "react";

export const STATUS_CHANGE_DELAY_MILLISECONDS = 500;

const useSettledStatus = (status: string): string => {
  const [firstStatus] = useState(status);
  const [isChangeDue, setIsChangeDue] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(
      () => setIsChangeDue(true),
      STATUS_CHANGE_DELAY_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, []);

  return isChangeDue ? status : firstStatus;
};

export default useSettledStatus;
