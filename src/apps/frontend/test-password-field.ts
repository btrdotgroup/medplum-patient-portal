import { screen } from "@testing-library/react";

const readPixels = (testIdentifier: string, ...properties: string[]) => {
  const style = getComputedStyle(screen.getByTestId(testIdentifier));

  return properties.reduce((total, property) => {
    const value = style.getPropertyValue(property);
    const pixels = parseFloat(value);
    if (!Number.isFinite(pixels)) {
      throw new Error(
        `Expected ${property} of ${testIdentifier} in pixels, but it is "${value}"`,
      );
    }
    return total + pixels;
  }, 0);
};

export const measureSpaceAroundEye = () => {
  const fieldHeight =
    readPixels("password-field", "border-top-width", "border-bottom-width") +
    readPixels("password", "padding-top", "line-height", "padding-bottom");
  const iconHeight = readPixels("password-visibility-icon", "height");
  const afterButton = readPixels(
    "space-after-password-visibility",
    "padding-right",
  );

  return {
    above: (fieldHeight - iconHeight) / 2,
    afterButton,
    right:
      readPixels("password-field", "border-right-width", "padding-right") +
      afterButton +
      readPixels("password-visibility", "padding-right"),
  };
};
