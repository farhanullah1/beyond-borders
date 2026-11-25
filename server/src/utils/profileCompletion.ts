export interface ProfileMeterInput {
  nationality?: string | null;
  current_country?: string | null;
  current_degree?: string | null;
  previous_qualification?: string | null;
  score_value?: number | null;
  field_of_study?: string | null;
  graduation_year?: number | null;
  english_test?: string | null;
  preferred_destination?: string | null;
  budget_amount?: number | null;
}

const isFilled = (val: string | number | null | undefined): boolean => {
  if (val === null || val === undefined) return false;
  if (typeof val === "string") return val.trim().length > 0;
  return !Number.isNaN(val);
};

export function calculateProfileCompletion(profile: ProfileMeterInput | null | undefined): number {
  if (!profile) return 0;

  const checks: boolean[] = [
    isFilled(profile.nationality),
    isFilled(profile.current_country),
    isFilled(profile.current_degree),
    isFilled(profile.previous_qualification),
    isFilled(profile.score_value),
    isFilled(profile.field_of_study),
    isFilled(profile.graduation_year),
    isFilled(profile.english_test) && profile.english_test?.trim() !== "None",
    isFilled(profile.preferred_destination),
    isFilled(profile.budget_amount),
  ];

  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}
