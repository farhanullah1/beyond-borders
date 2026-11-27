// Advisory password strength for the sign-up form. The server still enforces the minimum
// (8+ characters with a letter and a number); this nudges people toward something stronger.

export interface StrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  tips: string[];
  meetsMinimum: boolean;
}

const COMMON = ["password", "123456", "qwerty", "letmein", "welcome", "admin", "iloveyou", "abc123", "pakistan", "beyondborders"];

export function passwordStrength(pw: string, context: string[] = []): StrengthResult {
  const tips: string[] = [];
  const hasLower = /[a-z]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const meetsMinimum = pw.length >= 8 && /[A-Za-z]/.test(pw) && hasNumber;

  if (pw.length < 8) tips.push(`Use at least 8 characters (${8 - pw.length} more).`);
  if (!hasUpper) tips.push("Add an UPPERCASE letter.");
  if (!hasLower) tips.push("Add a lowercase letter.");
  if (!hasNumber) tips.push("Add a number (0-9).");
  if (!hasSymbol) tips.push("Add a symbol, like ! @ # $ or %.");

  const lower = pw.toLowerCase();
  const personal = context
    .flatMap((c) => c.toLowerCase().split(/[^a-z0-9]+/))
    .filter((w) => w.length >= 3);
  const isCommon = COMMON.some((c) => lower.includes(c));
  const isPersonal = personal.some((w) => lower.includes(w));
  const repeats = /(.)\1\1/.test(pw) || /(?:0123|1234|2345|3456|4567|5678|6789|abcd)/i.test(pw);
  if (isCommon) tips.unshift("Avoid common words like “password” or “123456”.");
  if (isPersonal) tips.unshift("Don't use your name or email in the password.");
  if (repeats) tips.push("Avoid repeated or sequential characters (aaa, 1234).");

  if (pw.length < 8) return { score: 0, label: "Too short", tips, meetsMinimum };

  let points = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length; // 1-4
  if (pw.length >= 12) points += 1;
  if (pw.length >= 16) points += 1;
  if (isCommon || isPersonal) points -= 2;
  if (repeats) points -= 1;
  if (pw.length >= 12 && tips.length === 0) tips.push("Great password.");

  const score = (points <= 1 ? 1 : points === 2 ? 1 : points === 3 ? 2 : points === 4 ? 3 : 4) as StrengthResult["score"];
  const label = (["Too short", "Weak", "Fair", "Good", "Strong"] as const)[score];
  if (score < 4 && pw.length < 12) tips.push("Longer is stronger: 12+ characters is best.");
  return { score, label, tips: tips.slice(0, 3), meetsMinimum };
}
