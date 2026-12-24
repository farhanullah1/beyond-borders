export type Role = "student" | "moderator" | "admin";

export interface StudentFile {
  id: number;
  category: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}
export interface FilesResponse {
  data: StudentFile[];
  categories: string[];
  limits: { max_file_bytes: number; max_files: number; used_files: number; used_bytes: number };
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  role?: Role;
  created_at: string;
}

// ---- Admin console --------------------------------------------------------------------
export interface AdminField {
  name: string;
  kind: "string" | "text" | "url" | "int" | "float" | "bool" | "date" | "json" | "ref";
  required: boolean;
  max?: number;
  ref?: string;
  unique?: boolean;
  options?: string[];
}
export interface AdminContentType {
  key: string;
  label: string;
  singular: string;
  group: string;
  description: string;
  title_field: string;
  subtitle_field: string | null;
  parent: { field: string; type: string } | null;
  fields: AdminField[];
  count: number;
}
export type AdminRecord = Record<string, unknown> & { id: number };
export interface AdminUser {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  is_suspended: boolean;
  suspended_reason: string | null;
  last_login_at: string | null;
  created_at: string;
}
export interface AuditEntry {
  id: number;
  actor_id: number | null;
  actor_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
export interface AdminOverview {
  viewer: { id: number; email: string; full_name: string; role: Role };
  users: { total: number; suspended: number; by_role: Record<Role, number> };
  moderation: { pending_posts: number; pending_replies: number; open_reports: number };
  content: Record<string, { label: string; total: number; needs_review: number }>;
  assistant?: { running: boolean; ai_enabled: boolean; provider: string | null; model: string | null; last_error: string | null; web_search?: boolean };
  scholarship_updates?: UpdateRun | null;
  recent_activity: AuditEntry[];
}

export interface AiHealthInfo {
  running: boolean;
  ai_enabled: boolean;
  provider: string | null;
  model: string | null;
  last_error: string | null;
  web_search?: boolean;
}

export interface AdminAssistantInfo {
  health: AiHealthInfo;
  /** A key saved in the admin console (only its last four characters are ever sent). */
  saved: { provider: string; label: string; last4: string; saved_at: string; saved_by: string | null } | null;
  /** A key set in the hosting environment (Render). */
  environment: { provider: string; label: string; last4: string } | null;
  /** True when the server runs the assistant itself and can restart it with a new key. */
  managed: boolean;
  providers: { key: string; label: string; hint: string; free: boolean }[];
}

export interface AiKeyCheck {
  ok: boolean;
  result: "valid" | "rejected" | "limited" | "unknown";
  message: string;
}

export interface UpdateRun {
  id: number;
  trigger: "schedule" | "admin";
  status: "running" | "done" | "failed" | "skipped";
  started_at: string;
  finished_at: string | null;
  added: number;
  redated: number;
  closed: number;
  notes: string[];
  error: string | null;
}

export interface UpdateSettings {
  enabled: boolean;
  every_days: 1 | 3 | 7 | 14;
  publish: "direct" | "review";
  max_new: number;
  check_next_rounds: boolean;
  watch_pages: string[];
}

export interface ScholarshipUpdatesInfo {
  settings: UpdateSettings;
  running: boolean;
  next_run_at: string | null;
  ai: { ready: boolean; web: boolean; provider: string | null; model: string | null; last_error: string | null };
  counts: { auto_total: number; waiting_review: number; live_now: number; closed_hidden: number };
  waiting: { id: number; name: string; country: string; closing_date: string; official_application_url: string; found_at: string | null }[];
  runs: UpdateRun[];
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

export interface CountryIntake {
  id: number;
  name: string;
  study_start: string | null;
  application_window: string | null;
  applies_to: string | null;
  notes: string | null;
}

export interface ScholarshipHighlight {
  name: string;
  summary: string;
  url: string;
}

export interface Country {
  id: number;
  name: string;
  slug: string;
  code: string;
  flag_emoji: string | null;
  tagline: string | null;
  overview: string | null;
  education_system: string | null;
  degree_programs: string[] | null;
  tuition_summary: string | null;
  tuition_min_usd: number | null;
  tuition_max_usd: number | null;
  tuition_notes: string | null;
  living_cost_summary: string | null;
  living_cost_monthly_min_usd: number | null;
  living_cost_monthly_max_usd: number | null;
  language_requirements: string | null;
  english_requirements: string | null;
  part_time_work: string | null;
  post_study_work: string | null;
  visa_summary: string | null;
  scholarship_summary: string | null;
  scholarship_highlights: ScholarshipHighlight[] | null;
  official_source_url: string | null;
  visa_portal_url: string | null;
  last_verified_at: string | null;
  next_review_date: string | null;
  verification_status: string;
  needs_review: boolean;
  intakes: CountryIntake[];
  links: Record<string, string>;
  universities_count: number;
}

export interface University {
  id: number;
  name: string;
  country: string;
  city: string | null;
  official_website: string | null;
  logo_url: string | null;
  initials: string;
  links: Record<string, string>;
  country_info?: {
    name: string;
    slug: string;
    flag_emoji: string | null;
    tuition_summary: string | null;
    living_cost_summary: string | null;
  } | null;
}

export interface CountryQuery {
  q?: string;
  max_tuition?: string;
  max_living?: string;
  sort?: string;
}

export interface ScholarshipEligibility {
  eligible_nationalities: string[];
  min_cgpa: number | null;
  cgpa_note: string | null;
  eligible_fields: string[];
  english_requirement_type: string | null;
  min_ielts_score: number | null;
  min_toefl_score: number | null;
  requires_professor_acceptance: boolean;
  additional_notes: string | null;
}

export interface Scholarship {
  id: number;
  name: string;
  country: string;
  university_name: string | null;
  funding_organization: string;
  degree_level: string;
  scholarship_category: string;
  financial_coverage_summary: string;
  monthly_stipend: string | null;
  tuition_fee_coverage: string | null;
  accommodation_support: string | null;
  travel_allowance: string | null;
  opening_date: string;
  closing_date: string;
  required_documents: string[];
  application_procedure: string;
  official_application_url: string;
  verification_status: string;
  last_verified_at: string | null;
  needs_review: boolean;
  timeline_status: "Upcoming" | "Open" | "Closed";
  days_until_close: number | null;
  eligibility: ScholarshipEligibility | null;
  /** "auto" when found on an official website by the automatic updates. */
  source?: string;
  found_at?: string | null;
}

export interface ScholarshipMatch {
  label: string;
  score: number;
  met: string[];
  not_met: string[];
  needs_confirmation: string[];
  disclaimer: string;
}

export interface ScholarshipQuery {
  q?: string;
  country?: string;
  degree?: string;
  category?: string;
  include_closed?: string;
}

const toQuery = (query: object) => {
  const params = new URLSearchParams(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== "") as [string, string][]
  );
  const qs = params.toString();
  return qs ? `?${qs}` : "";
};

export interface Professor {
  id: number;
  name: string;
  designation: string;
  department: string;
  public_email: string | null;
  faculty_profile_url: string | null;
  lab_name: string | null;
  lab_website: string | null;
  bio: string | null;
  supervision_status: string;
  verification_status: string;
  last_verified_at: string | null;
  needs_review: boolean;
  is_demo: boolean;
  university: { id: number; name: string; country: string; city: string | null } | null;
  research_areas: { id: number; field_name: string; keywords: string | null }[];
  publications?: { id: number; title: string; year: number; venue: string | null; link: string | null }[];
}

export interface EmailDraft {
  subject: string;
  body: string;
  tips: string[];
  disclaimer: string;
  to: string | null;
  is_demo: boolean;
}

export interface GuideProgress {
  completed: number;
  total: number;
  percent: number;
  next_step_number: number | null;
}

export interface GuideSummary {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  estimated_timeline: string | null;
  country: { name: string; slug: string; flag_emoji: string | null } | null;
  step_count: number;
  progress: GuideProgress | null;
  verification_status: string;
  needs_review: boolean;
  last_verified_at: string | null;
}

export interface GuideStep {
  id: number;
  step_number: number;
  title: string;
  summary: string;
  details: string | null;
  estimated_time: string | null;
  is_optional: boolean;
  official_links: { label: string; url: string }[] | null;
  linked_label: string | null;
  action_path: string | null;
  completed: boolean | null;
  documents: { id: number; name: string; description: string | null; is_mandatory: boolean }[];
}

export interface GuideDetail extends Omit<GuideSummary, "step_count"> {
  official_source_url: string | null;
  steps: GuideStep[];
}

export interface ChecklistItem {
  name: string;
  done: boolean;
}

export interface Application {
  id: number;
  university_id: number | null;
  custom_university_name: string | null;
  university_name: string;
  country: string | null;
  program_name: string;
  degree_level: string;
  application_deadline: string | null;
  scholarship_deadline: string | null;
  submission_date: string | null;
  status: string;
  interview_status: string;
  admission_decision: string;
  portal_url: string | null;
  application_fee_paid: boolean;
  notes: string | null;
  checklist: ChecklistItem[];
  checklist_done: number;
  days_left: number | null;
  urgency: "none" | "passed" | "urgent" | "soon" | "later" | "done";
}

export interface TrackerMetrics {
  total: number;
  in_progress: number;
  submitted: number;
  accepted: number;
  urgent_deadlines: number;
  missed_deadlines: number;
}

export interface TrackerOptions {
  statuses: string[];
  degree_levels: string[];
  interview_statuses: string[];
  decisions: string[];
  default_checklist: ChecklistItem[];
}

export type ApplicationInput = Partial<
  Pick<
    Application,
    | "university_id"
    | "custom_university_name"
    | "program_name"
    | "degree_level"
    | "application_deadline"
    | "scholarship_deadline"
    | "submission_date"
    | "status"
    | "interview_status"
    | "admission_decision"
    | "portal_url"
    | "application_fee_paid"
    | "notes"
    | "checklist"
  >
>;

/** Error carrying the server's per-field messages, so forms can show them next to each field. */
export class ApiError extends Error {
  constructor(message: string, public fields: Record<string, string[]> = {}) {
    super(message);
  }
}

export interface VisaSummary {
  country: string;
  country_code: string;
  flag_emoji: string | null;
  visa_title: string;
  financial_amount_formatted: string;
  processing_time: string;
  needs_review: boolean;
}

export interface VisaItem {
  id: number;
  stage: string;
  title: string;
  description: string;
  is_mandatory: boolean;
  official_form_url: string | null;
  completed: boolean | null;
}

export interface VisaGuide extends VisaSummary {
  financial_type: string;
  financial_amount_num: number;
  currency: string;
  financial_details: string;
  approved_providers: string[];
  embassy_name: string;
  embassy_portal_url: string;
  appointment_system: string | null;
  part_time_work: string;
  post_study_work: string;
  health_insurance: string;
  arrival_procedures: string;
  official_source_url: string;
  verification_status: string;
  last_verified_at: string | null;
  stages: { stage: string; items: VisaItem[] }[];
  progress: { completed: number; total: number } | null;
}

export interface CommunityPostSummary {
  id: number;
  title: string;
  excerpt: string;
  category: string;
  country: string | null;
  university: { id: number; name: string } | null;
  author_name: string;
  is_team: boolean;
  is_own: boolean;
  helpful_count: number;
  reply_count: number;
  created_at: string;
}

export interface CommunityReply {
  id: number;
  body: string;
  status: string;
  status_note: string | null;
  author_name: string;
  is_team: boolean;
  is_own: boolean;
  created_at: string;
  risk_flags?: string[] | null;
}

export interface CommunityPost extends Omit<CommunityPostSummary, "excerpt" | "reply_count"> {
  body: string;
  status: string;
  status_note: string | null;
  replies: CommunityReply[];
  marked_helpful: boolean;
  is_moderator: boolean;
  risk_flags?: string[] | null;
  moderation_note?: string | null;
}

export interface CommunityFilters {
  categories: string[];
  countries: string[];
  universities: { id: number; name: string; country: string }[];
  sorts: string[];
  report_reasons: { value: string; label: string }[];
}

export interface DocumentGuide {
  doc_type: string;
  title: string;
  category: string;
  ai_supported: boolean;
  summary: string;
  structure: string[];
  checklist: string[];
  mistakes_to_avoid: string[];
  progress: { status: string; checklist_done: number[]; notes: string } | null;
}

export interface DocumentDraft {
  id: number;
  doc_type: string;
  action: string;
  target_university: string | null;
  target_program: string | null;
  user_facts: string;
  content: string;
  source: "ai" | "outline";
  created_at: string;
}

export interface AssistantSource {
  title: string;
  link: string;
  source_url: string | null;
  verified: boolean;
}

export interface AssistantReply {
  answer: string;
  sources: AssistantSource[];
  used_ai: boolean;
  web_sources?: { title: string; url: string }[];
  used_web?: boolean;
  /** Gemini only: Google's search suggestions, shown with answers that used Google Search. */
  search_widget?: string | null;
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

  // A reply that isn't JSON (for example an error page from a proxy) must not crash the page.
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, data?.details ?? {});
  }
  if (data === null || typeof data !== "object") {
    throw new Error("The server sent an unexpected reply. Please try again.");
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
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
  listCountries: (query: CountryQuery = {}) => {
    const params = new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== "") as [string, string][]
    );
    const qs = params.toString();
    return request<{ count: number; data: Country[] }>(`/api/countries${qs ? `?${qs}` : ""}`);
  },
  listUniversities: (query: { q?: string; country?: string } = {}) => {
    const params = new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== "") as [string, string][]
    );
    const qs = params.toString();
    return request<{ count: number; data: University[] }>(`/api/universities${qs ? `?${qs}` : ""}`);
  },
  getUniversityFilters: () => request<{ countries: string[] }>("/api/universities/filters"),
  getUniversity: (id: string) =>
    request<{ data: University }>(`/api/universities/${encodeURIComponent(id)}`),
  listScholarships: (query: ScholarshipQuery = {}) =>
    request<{ count: number; data: Scholarship[] }>(`/api/scholarships${toQuery(query)}`),
  getScholarshipFilters: () =>
    request<{ countries: string[]; degree_levels: string[]; categories: string[] }>("/api/scholarships/filters"),
  getScholarship: (id: string) =>
    request<{ data: Scholarship; match: ScholarshipMatch | null; saved: boolean }>(
      `/api/scholarships/${encodeURIComponent(id)}`
    ),
  getScholarshipMatches: () =>
    request<{ count: number; data: Array<Scholarship & { match: ScholarshipMatch }> }>("/api/scholarships/matches"),
  getSavedScholarships: () =>
    request<{ count: number; data: Scholarship[] }>("/api/scholarships/saved"),
  saveScholarship: (id: number) =>
    request<{ saved: boolean }>(`/api/scholarships/${id}/save`, { method: "POST" }),
  unsaveScholarship: (id: number) =>
    request<{ saved: boolean }>(`/api/scholarships/${id}/save`, { method: "DELETE" }),
  listProfessors: (query: { q?: string; country?: string; area?: string; open_only?: string } = {}) =>
    request<{ count: number; data: Professor[] }>(`/api/professors${toQuery(query)}`),
  getProfessorFilters: () =>
    request<{ research_areas: string[]; countries: string[]; universities: { id: number; name: string }[] }>(
      "/api/professors/filters"
    ),
  getProfessor: (id: string) => request<{ data: Professor }>(`/api/professors/${encodeURIComponent(id)}`),
  draftProfessorEmail: (id: number, body: { purpose: string; intake: string; paper_title: string; background: string }) =>
    request<EmailDraft>(`/api/professors/${id}/email-draft`, { method: "POST", body: JSON.stringify(body) }),
  listGuides: (query: { q?: string; country?: string } = {}) =>
    request<{ count: number; data: GuideSummary[] }>(`/api/guides${toQuery(query)}`),
  getGuide: (key: string) => request<{ data: GuideDetail }>(`/api/guides/${encodeURIComponent(key)}`),
  setGuideStep: (guideId: number, stepId: number, completed: boolean) =>
    request<{ step_id: number; completed: boolean; progress: GuideProgress }>(
      `/api/guides/${guideId}/steps/${stepId}/progress`,
      { method: "POST", body: JSON.stringify({ completed }) }
    ),
  resetGuide: (guideId: number) => request<{ reset: boolean }>(`/api/guides/${guideId}/progress`, { method: "DELETE" }),
  getTracker: () => request<{ count: number; metrics: TrackerMetrics; data: Application[] }>("/api/tracker"),
  getTrackerOptions: () => request<TrackerOptions>("/api/tracker/options"),
  createApplication: (body: ApplicationInput) =>
    request<{ data: Application }>("/api/tracker", { method: "POST", body: JSON.stringify(body) }),
  updateApplication: (id: number, body: ApplicationInput) =>
    request<{ data: Application }>(`/api/tracker/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  moveApplication: (id: number, status: string) =>
    request<{ data: Application }>(`/api/tracker/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deleteApplication: (id: number) => request<{ deleted: boolean }>(`/api/tracker/${id}`, { method: "DELETE" }),
  listVisaGuides: () => request<{ count: number; data: VisaSummary[] }>("/api/visa"),
  getVisaGuide: (country: string) => request<{ data: VisaGuide }>(`/api/visa/${encodeURIComponent(country)}`),
  setVisaItem: (itemId: number, completed: boolean) =>
    request<{ progress: { completed: number; total: number } }>(`/api/visa/items/${itemId}/progress`, {
      method: "POST",
      body: JSON.stringify({ completed }),
    }),
  listPosts: (query: { q?: string; category?: string; country?: string; sort?: string; page?: string } = {}) =>
    request<{ total: number; page: number; pages: number; data: CommunityPostSummary[] }>(`/api/community/posts${toQuery(query)}`),
  getCommunityFilters: () => request<CommunityFilters>("/api/community/filters"),
  getPost: (id: string) => request<{ data: CommunityPost }>(`/api/community/posts/${encodeURIComponent(id)}`),
  createPost: (body: { title: string; body: string; category: string; country?: string | null; university_id?: number | null }) =>
    request<{ id: number; held: boolean; message: string }>("/api/community/posts", { method: "POST", body: JSON.stringify(body) }),
  replyToPost: (id: number, body: string) =>
    request<{ id: number; held: boolean; message: string }>(`/api/community/posts/${id}/replies`, { method: "POST", body: JSON.stringify({ body }) }),
  toggleHelpful: (id: number) =>
    request<{ helpful: boolean; helpful_count: number }>(`/api/community/posts/${id}/helpful`, { method: "POST" }),
  reportContent: (body: { target_type: "post" | "reply"; target_id: number; reason: string; details?: string }) =>
    request<{ reported: boolean; auto_hidden: boolean }>("/api/community/reports", { method: "POST", body: JSON.stringify(body) }),
  getModerationQueue: () =>
    request<{ posts: (CommunityPost & { title: string })[]; replies: (CommunityReply & { post: { id: number; title: string } })[]; reports: { id: number; target_type: string; target_id: number; reason: string; details: string | null }[] }>(
      "/api/community/moderation"
    ),
  moderate: (kind: "post" | "reply", id: number, action: "approve" | "remove", note?: string) =>
    request<{ status: string }>(`/api/community/moderation/${kind}/${id}`, { method: "POST", body: JSON.stringify({ action, note }) }),
  listDocuments: () => request<{ statuses: string[]; data: DocumentGuide[] }>("/api/documents"),
  saveDocument: (docType: string, body: { status?: string; checklist_done?: number[]; notes?: string }) =>
    request<{ data: unknown }>(`/api/documents/${encodeURIComponent(docType)}`, { method: "PUT", body: JSON.stringify(body) }),
  listDrafts: (docType: string) => request<{ data: DocumentDraft[] }>(`/api/documents/${encodeURIComponent(docType)}/drafts`),
  createDraft: (body: { doc_type: string; action: string; user_input: string; target_university: string; target_program: string }) =>
    request<{ data: DocumentDraft; disclaimer: string; ai_available: boolean }>("/api/documents/drafts", { method: "POST", body: JSON.stringify(body) }),
  getAssistantInfo: () =>
    request<{ available: boolean; mode?: "ai" | "records" | "starting" | "off"; provider?: string | null; web?: boolean; suggestions: string[] }>(
      "/api/assistant/info"
    ),
  askAssistant: (message: string, history: { role: "user" | "assistant"; content: string }[]) =>
    request<AssistantReply>("/api/assistant/chat", { method: "POST", body: JSON.stringify({ message, history }) }),
  getCountry: (slug: string) =>
    request<{ data: Country }>(`/api/countries/${encodeURIComponent(slug)}`),

  // ---- admin console
  adminOverview: () => request<AdminOverview>("/api/admin/overview"),
  adminScholarshipUpdates: () => request<ScholarshipUpdatesInfo>("/api/admin/scholarship-updates"),
  adminSaveUpdateSettings: (settings: UpdateSettings) =>
    request<{ settings: UpdateSettings; next_run_at: string | null }>("/api/admin/scholarship-updates/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),
  adminRunUpdates: () => request<{ started: boolean }>("/api/admin/scholarship-updates/run", { method: "POST" }),
  adminAssistant: () => request<AdminAssistantInfo>("/api/admin/assistant"),
  adminSaveAiKey: (provider: string, api_key: string) =>
    request<{ saved: NonNullable<AdminAssistantInfo["saved"]>; test: AiKeyCheck; restarted: boolean }>("/api/admin/assistant/key", {
      method: "PUT",
      body: JSON.stringify({ provider, api_key }),
    }),
  adminRemoveAiKey: () => request<{ removed: boolean; restarted: boolean }>("/api/admin/assistant/key", { method: "DELETE" }),
  adminPublishScholarship: (id: number) =>
    request<{ id: number; published: boolean }>(`/api/admin/scholarship-updates/${id}/publish`, { method: "POST" }),
  adminUsers: (p: { q?: string; role?: string; status?: string; page?: number }) =>
    request<Paged<AdminUser>>(`/api/admin/users${qs(p)}`),
  adminSetRole: (id: number, role: Role) =>
    request<{ user: AdminUser }>(`/api/admin/users/${id}/role`, { method: "PATCH", body: JSON.stringify({ role }) }),
  adminSuspend: (id: number, reason: string) =>
    request<{ user: AdminUser }>(`/api/admin/users/${id}/suspend`, { method: "POST", body: JSON.stringify({ reason }) }),
  adminRestore: (id: number) => request<{ user: AdminUser }>(`/api/admin/users/${id}/restore`, { method: "POST" }),
  adminAudit: (p: { group?: string; action?: string; actor?: string; page?: number }) =>
    request<Paged<AuditEntry> & { actions: string[] }>(`/api/admin/audit${qs(p)}`),
  adminContentTypes: () => request<{ types: AdminContentType[] }>("/api/admin/content"),
  adminList: (type: string, p: { q?: string; parent?: number | null; review?: boolean; page?: number }) =>
    request<Paged<AdminRecord>>(`/api/admin/content/${type}${qs({ ...p, review: p.review ? 1 : undefined })}`),
  adminOptions: (type: string) => request<{ options: { id: number; label: string }[] }>(`/api/admin/content/${type}/options`),
  adminGet: (type: string, id: number) => request<{ item: AdminRecord }>(`/api/admin/content/${type}/${id}`),
  adminCreate: (type: string, data: Record<string, unknown>) =>
    request<{ item: AdminRecord }>(`/api/admin/content/${type}`, { method: "POST", body: JSON.stringify(data) }),
  adminUpdate: (type: string, id: number, data: Record<string, unknown>) =>
    request<{ item: AdminRecord }>(`/api/admin/content/${type}/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  adminVerify: (type: string, id: number) =>
    request<{ item: AdminRecord }>(`/api/admin/content/${type}/${id}/verify`, { method: "POST" }),
  adminDelete: (type: string, id: number) =>
    request<{ deleted: boolean }>(`/api/admin/content/${type}/${id}`, { method: "DELETE" }),

  // ---- student documents (uploads)
  listFiles: () => request<FilesResponse>("/api/files"),
  uploadFile: async (file: File, category: string) => {
    const res = await fetch("/api/files", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name),
        "X-File-Category": category,
      },
      body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(data?.error || `Upload failed (${res.status})`, {});
    return data as { data: StudentFile };
  },
  deleteFile: (id: number) => request<{ deleted: boolean }>(`/api/files/${id}`, { method: "DELETE" }),
  fileUrl: (id: number, view = false) => `/api/files/${id}/download${view ? "?view=1" : ""}`,
  authProviders: () => request<{ google: boolean }>("/api/auth/providers"),
};
