import { useEffect, useState, type FormEvent } from "react";
import { api, type StudentProfile } from "../api/client";

interface ProfilePageProps {
  onCompletionChange: (percent: number) => void;
}

export function ProfilePage({ onCompletionChange }: ProfilePageProps) {
  const [form, setForm] = useState<Partial<StudentProfile>>({
    nationality: "Pakistan",
    current_country: "",
    current_degree: "",
    previous_qualification: "",
    score_type: "cgpa",
    score_scale: 4.0,
    score_value: null,
    field_of_study: "",
    graduation_year: null,
    english_test: "None",
    english_score: null,
    preferred_destination: "",
    budget_amount: null,
    budget_currency: "USD",
  });
  const [completion, setCompletion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setForm(res.profile);
        setCompletion(res.completion_percent);
        onCompletionChange(res.completion_percent);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load profile"))
      .finally(() => setLoading(false));
  }, [onCompletionChange]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await api.updateProfile({
        nationality: form.nationality || "Pakistan",
        current_country: form.current_country || null,
        current_degree: form.current_degree || null,
        previous_qualification: form.previous_qualification || null,
        score_type: form.score_type || "cgpa",
        score_scale: Number(form.score_scale || 4.0),
        score_value: form.score_value !== null && form.score_value !== undefined && String(form.score_value) !== "" ? Number(form.score_value) : null,
        field_of_study: form.field_of_study || null,
        graduation_year: form.graduation_year !== null && form.graduation_year !== undefined && String(form.graduation_year) !== "" ? Number(form.graduation_year) : null,
        english_test: form.english_test || "None",
        english_score: form.english_score !== null && form.english_score !== undefined && String(form.english_score) !== "" ? Number(form.english_score) : null,
        preferred_destination: form.preferred_destination || null,
        budget_amount: form.budget_amount !== null && form.budget_amount !== undefined && String(form.budget_amount) !== "" ? Number(form.budget_amount) : null,
        budget_currency: form.budget_currency || "USD",
      });
      setForm(res.profile);
      setCompletion(res.completion_percent);
      onCompletionChange(res.completion_percent);
      setMessage("Profile saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">Student Profile</h1>
          <span className="text-lg font-bold text-indigo-600">{completion}% Complete</span>
        </div>
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-600 rounded-full transition-all duration-300"
            style={{ width: `${completion}%` }}
          />
        </div>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nationality</label>
            <input
              type="text"
              value={form.nationality ?? "Pakistan"}
              onChange={(e) => setForm({ ...form, nationality: e.target.value })}
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Current Country</label>
            <input
              type="text"
              value={form.current_country ?? ""}
              onChange={(e) => setForm({ ...form, current_country: e.target.value })}
              placeholder="e.g. Pakistan"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Current Degree</label>
            <input
              type="text"
              value={form.current_degree ?? ""}
              onChange={(e) => setForm({ ...form, current_degree: e.target.value })}
              placeholder="e.g. Bachelor's"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Previous Qualification
            </label>
            <input
              type="text"
              value={form.previous_qualification ?? ""}
              onChange={(e) => setForm({ ...form, previous_qualification: e.target.value })}
              placeholder="e.g. BS Computer Science"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Field of Study</label>
            <input
              type="text"
              value={form.field_of_study ?? ""}
              onChange={(e) => setForm({ ...form, field_of_study: e.target.value })}
              placeholder="e.g. Computer Science"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Graduation Year</label>
            <input
              type="number"
              value={form.graduation_year ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  graduation_year: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="e.g. 2025"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Score Value</label>
            <input
              type="number"
              step="0.01"
              value={form.score_value ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  score_value: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="e.g. 3.65"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">English Test</label>
            <select
              value={form.english_test ?? "None"}
              onChange={(e) => setForm({ ...form, english_test: e.target.value })}
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300 bg-white"
            >
              <option value="None">None</option>
              <option value="IELTS">IELTS</option>
              <option value="TOEFL">TOEFL</option>
              <option value="PTE">PTE</option>
              <option value="Duolingo">Duolingo</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Preferred Destination
            </label>
            <input
              type="text"
              value={form.preferred_destination ?? ""}
              onChange={(e) => setForm({ ...form, preferred_destination: e.target.value })}
              placeholder="e.g. Germany"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Annual Budget ({form.budget_currency ?? "USD"})
            </label>
            <input
              type="number"
              value={form.budget_amount ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  budget_amount: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="e.g. 12000"
              className="w-full min-h-[48px] px-4 py-3 text-base rounded-xl border border-slate-300"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full md:w-auto min-h-[48px] px-8 py-3 rounded-xl bg-indigo-600 text-white font-semibold text-base hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}
