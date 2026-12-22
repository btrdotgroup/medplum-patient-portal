import { screen } from "@testing-library/react";

const readPixels = (testIdentifier: string, ...properties: string[]) => {
  const style = getComputedStyle(screen.getByTestId(testIdentifier));
  return properties.reduce(
    (total, property) => total + parseFloat(style.getPropertyValue(property)),
    0,
  );
};

export const measureSpaceAroundEye = () => {
  const fieldHeight =
    readPixels("password-field", "border-top-width", "border-bottom-width") +
    readPixels("password", "padding-top", "line-height", "padding-bottom");
  const iconHeight = readPixels("password-visibility-icon", "height");

  return {
    above: (fieldHeight - iconHeight) / 2,
    right:
      readPixels("password-field", "border-right-width", "padding-right") +
      readPixels("password-visibility", "padding-right") +
      readPixels("password-visibility-space", "padding-right"),
  };
};
