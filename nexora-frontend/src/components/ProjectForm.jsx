import { useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Heart,
  ImagePlus,
  Loader2,
  Plus,
  Rocket,
  UploadCloud,
  X,
} from "lucide-react";

const POPULAR_TECH_TAGS = [
  "React",
  "Java",
  "Spring Boot",
  "TypeScript",
  "Tailwind CSS",
  "MySQL",
  "Python",
  "Node.js",
  "Docker",
  "MongoDB",
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function GithubIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export default function ProjectForm({
  heading,
  subtitle,
  submitLabel,
  submittingLabel,
  formData,
  setFormData,
  preview,
  setPreview,
  setImage,
  loading,
  onSubmit,
  onCancel,
  onError,
}) {
  const [tagInput, setTagInput] = useState("");
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      if (preview && preview.startsWith("blob:")) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  const tags = useMemo(
    () =>
      (formData.techStack || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [formData.techStack]
  );

  const updateTags = (nextTags) => {
    setFormData((prev) => ({
      ...prev,
      techStack: nextTags.join(", "),
    }));
  };

  const addTag = (raw) => {
    const cleaned = raw.replace(/,/g, "").trim();
    if (!cleaned) return;
    if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTagInput("");
      return;
    }
    updateTags([...tags, cleaned]);
    setTagInput("");
  };

  const removeTag = (tagToRemove) => {
    updateTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleTagKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError?.("Please select a valid image file");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onError?.("Image must be 5MB or smaller");
      return;
    }
    if (preview && preview.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  const clearSelectedImage = () => {
    if (preview && preview.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }
    setImage(null);
    setPreview(null);
  };

  const handleSubmitForm = (e) => {
    e.preventDefault();
    if (tagInput.trim()) {
      addTag(tagInput);
    }
    if (tags.length === 0 && !tagInput.trim()) {
      onError?.("Please add at least one tech stack tag");
      return;
    }
    onSubmit(e);
  };

  const availableSuggestions = POPULAR_TECH_TAGS.filter(
    (chip) => !tags.some((t) => t.toLowerCase() === chip.toLowerCase())
  );

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-10 px-4 sm:px-6 transition-colors">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* FORM CARD */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                {heading}
              </h2>
              {subtitle && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Project Title
              </label>
              <input
                type="text"
                name="title"
                placeholder="e.g. Nexora Real-Time Dev Hub"
                value={formData.title}
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                required
                className="input-style text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Description
              </label>
              <textarea
                name="description"
                placeholder="Explain what your project solves, architecture highlights, and key features..."
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                required
                rows={4}
                className="input-style resize-none text-sm"
              />
            </div>

            {/* TECH STACK TAG BUILDER */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tech Stack
              </label>
              <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 focus-within:ring-2 focus-within:ring-indigo-500">
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="hover:text-rose-200"
                        title={`Remove ${tag}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    onBlur={() => {
                      if (tagInput.trim()) addTag(tagInput);
                    }}
                    placeholder={tags.length === 0 ? "Type tech & press Enter (e.g. React, Java)" : "Add another..."}
                    className="flex-1 min-w-[140px] bg-transparent text-sm text-slate-900 dark:text-white outline-none px-1 py-0.5"
                  />
                </div>
              </div>

              {availableSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Quick add:</span>
                  {availableSuggestions.slice(0, 6).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addTag(chip)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                    >
                      <Plus className="w-3 h-3" />
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  GitHub URL (optional)
                </label>
                <input
                  type="url"
                  name="githubLink"
                  placeholder="https://github.com/user/repo"
                  value={formData.githubLink}
                  onChange={(e) => setFormData((prev) => ({ ...prev, githubLink: e.target.value }))}
                  className="input-style text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Live Demo URL (optional)
                </label>
                <input
                  type="url"
                  name="liveDemoLink"
                  placeholder="https://your-app.vercel.app"
                  value={formData.liveDemoLink}
                  onChange={(e) => setFormData((prev) => ({ ...prev, liveDemoLink: e.target.value }))}
                  className="input-style text-sm"
                />
              </div>
            </div>

            {/* DRAG & DROP COVER IMAGE */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Cover Image (optional, max 5MB)
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
                className={`relative rounded-xl border-2 border-dashed p-4 text-center transition ${
                  dragActive
                    ? "border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30"
                    : "border-slate-300 dark:border-slate-700 hover:border-indigo-400"
                }`}
              >
                <input
                  id="project-cover-input"
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="hidden"
                />
                <label
                  htmlFor="project-cover-input"
                  className="cursor-pointer flex flex-col items-center gap-1.5 text-slate-500 dark:text-slate-400"
                >
                  <UploadCloud className="w-6 h-6 text-indigo-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Click to upload or drag & drop
                  </span>
                  <span className="text-[11px]">PNG, JPG, WebP up to 5MB</span>
                </label>

                {preview && (
                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove image
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="w-full sm:w-1/3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-2/3 py-2.5 rounded-xl font-semibold transition text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm inline-flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? submittingLabel : submitLabel}
              </button>
            </div>
          </form>
        </div>

        {/* LIVE CARD PREVIEW */}
        <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-20">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Live Feed Preview
          </p>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="h-44 bg-slate-100 dark:bg-slate-950/70 flex items-center justify-center overflow-hidden">
              {preview ? (
                <img src={preview} alt="Project preview" className="w-full h-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-slate-400 text-xs">
                  <ImagePlus className="w-6 h-6" />
                  <span>Cover preview appears here</span>
                </div>
              )}
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                  {formData.title.trim() || "Your Project Title"}
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 shrink-0">
                  <Heart className="w-3.5 h-3.5" />0
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-3">
                {formData.description.trim() ||
                  "Your project description will appear here in the community feed."}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(tags.length > 0 ? tags : ["Tech Stack"]).slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              {(formData.githubLink || formData.liveDemoLink) && (
                <div className="flex items-center gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs font-semibold">
                  {formData.githubLink && (
                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <GithubIcon className="w-3.5 h-3.5" />
                      GitHub
                    </span>
                  )}
                  {formData.liveDemoLink && (
                    <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                      <ExternalLink className="w-3.5 h-3.5" />
                      Live Demo
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
