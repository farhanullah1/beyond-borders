import { describe, it, expect } from "vitest";
import { calculateProfileCompletion } from "../src/utils/profileCompletion.js";

describe("calculateProfileCompletion", () => {
  it("returns 0% when profile is null or undefined", () => {
    expect(calculateProfileCompletion(null)).toBe(0);
    expect(calculateProfileCompletion(undefined)).toBe(0);
  });

  it("counts default nationality=Pakistan as 10% and ignores english_test='None'", () => {
    const pct = calculateProfileCompletion({
      nationality: "Pakistan",
      english_test: "None",
    });
    expect(pct).toBe(10);
  });

  it("returns 50% when 5 of 10 fields are filled", () => {
    const pct = calculateProfileCompletion({
      nationality: "Pakistan",
      current_country: "Pakistan",
      current_degree: "Bachelor's",
      field_of_study: "Computer Science",
      preferred_destination: "Germany",
      english_test: "None",
    });
    expect(pct).toBe(50);
  });

  it("returns 100% when all 10 fields are filled and english_test is not 'None'", () => {
    const pct = calculateProfileCompletion({
      nationality: "Pakistan",
      current_country: "Pakistan",
      current_degree: "Bachelor's",
      previous_qualification: "BS CS",
      score_value: 3.65,
      field_of_study: "Computer Science",
      graduation_year: 2025,
      english_test: "IELTS",
      preferred_destination: "Germany",
      budget_amount: 12000,
    });
    expect(pct).toBe(100);
  });
});
