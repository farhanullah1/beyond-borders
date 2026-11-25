export interface User {
  id: number;
  full_name: string;
  email: string;
  created_at: string;
}

export interface StudentProfile {
  id: number;
  user_id: number;
  nationality: string;
  current_country: string | null;
  current_degree: string | null;
  previous_qualification: string | null;
  score_type: string;
  score_scale: number;
  score_value: number | null;
  field_of_study: string | null;
  graduation_year: number | null;
  english_test: string;
  english_score: number | null;
  preferred_destination: string | null;
  budget_amount: number | null;
  budget_currency: string;
  updated_at: string;
}

export interface AuthResponse {
  user: User;
  completion_percent: number;
}

export interface ProfileResponse {
  profile: StudentProfile;
  completion_percent: number;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data as T;
}

export const api = {
  register: (body: { full_name: string; email: string; password: string }) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  logout: () =>
    request<{ message: string }>("/api/auth/logout", { method: "POST" }),
  getMe: () => request<AuthResponse>("/api/me"),
  getProfile: () => request<ProfileResponse>("/api/profile"),
  updateProfile: (body: Partial<StudentProfile>) =>
    request<ProfileResponse>("/api/profile", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
};
