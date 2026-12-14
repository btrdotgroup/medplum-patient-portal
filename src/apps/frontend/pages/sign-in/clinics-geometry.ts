import type { FloatingRecord } from "./sign-in-content";

export const VIEW_WIDTH = 707;
export const VIEW_HEIGHT = 740;
export const RECORD_WIDTH = 184;
export const RECORD_HEIGHT = 56;
export const PATIENT_CARD = {
  left: (VIEW_WIDTH - 300) / 2,
  top: 560,
  width: 300,
  height: 164,
};

const TRAIL_END = {
  x: PATIENT_CARD.left + PATIENT_CARD.width / 2,
  y: PATIENT_CARD.top,
};

const readTrailStart = (record: FloatingRecord) => ({
  x: record.left + RECORD_WIDTH / 2,
  y: record.top + RECORD_HEIGHT,
});

export const drawTrail = (record: FloatingRecord) => {
  const start = readTrailStart(record);
  const middle = (start.y + TRAIL_END.y) / 2;
  return `M ${TRAIL_END.x} ${TRAIL_END.y} C ${TRAIL_END.x} ${middle} ${start.x} ${middle} ${start.x} ${start.y}`;
};
