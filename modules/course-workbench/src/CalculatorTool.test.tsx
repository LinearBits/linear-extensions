import { fireEvent, render, screen } from "@testing-library/react";
import type { CourseStudyCalculator } from "@linearbits/sdk";
import { expect, it } from "vitest";
import { CalculatorTool } from "./CalculatorTool";

const goSliceCalculator: CourseStudyCalculator = {
  id: "go-slice-growth-sim",
  title: "Go Slice Backing-Array Growth & Aliasing Simulator",
  summary: "Inspect repeated append calls and copied elements.",
  preset: "go-slice-growth",
  inputs: [
    {
      id: "appends",
      label: "Sequential append calls",
      kind: "range",
      min: 1,
      max: 64,
      step: 1,
      defaultValue: 20,
      unit: " items",
    },
    {
      id: "initialCap",
      label: "Initial capacity make([]T, 0, cap)",
      kind: "range",
      min: 0,
      max: 64,
      step: 1,
      defaultValue: 0,
      unit: " slots",
    },
  ],
};

it("reports copied elements when the Go example grows only once", () => {
  render(<CalculatorTool spec={goSliceCalculator} />);
  fireEvent.change(screen.getByRole("slider", { name: /^Initial capacity/ }), {
    target: { value: "8" },
  });
  fireEvent.change(
    screen.getByRole("slider", { name: /^Sequential append calls/ }),
    {
      target: { value: "9" },
    },
  );
  expect(screen.getByText("len=9, cap=16")).toBeTruthy();
  expect(screen.getByText("1 alloc")).toBeTruthy();
  expect(screen.getByText("8 elements copied")).toBeTruthy();

  fireEvent.change(
    screen.getByRole("slider", { name: /^Sequential append calls/ }),
    {
      target: { value: "8" },
    },
  );
  expect(screen.getByText("0 allocs")).toBeTruthy();
  expect(screen.getByText("No elements copied")).toBeTruthy();
});
