import { useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";

function CreateProject() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    techStack: "",
    githubLink: "",
    liveDemoLink: "",
  });

  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    setImage(file);
    if (file) {
      setPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    try {
      setLoading(true);
      const data = new FormData();
      data.append("title", formData.title);
      data.append("description", formData.description);
      data.append("techStack", formData.techStack);
      data.append("githubLink", formData.githubLink);
      data.append("liveDemoLink", formData.liveDemoLink);
      if (image) {
        data.append("file", image);
      }

      await API.post("/projects", data);
      showToast("Project created!", "success");
      navigate("/projects");
    } catch (error) {
      showToast(error.response?.data || "Failed to create project", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090D16] px-4 py-8 transition-colors">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-lg">
        <h2 className="text-xl sm:text-2xl font-bold mb-1 text-slate-900 dark:text-white text-center">
          🚀 Create Project
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 text-center mb-6">
          Share what you are building with the community
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="title"
            placeholder="Project Title"
            value={formData.title}
            onChange={handleChange}
            required
            className="input-style text-sm sm:text-base"
          />

          <textarea
            name="description"
            placeholder="Project Description"
            value={formData.description}
            onChange={handleChange}
            required
            rows="3"
            className="input-style resize-none text-sm sm:text-base"
          />

          <input
            type="text"
            name="techStack"
            placeholder="Tech Stack (e.g. React, Spring Boot, MySQL)"
            value={formData.techStack}
            onChange={handleChange}
            required
            className="input-style text-sm sm:text-base"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              name="githubLink"
              placeholder="GitHub Link (optional)"
              value={formData.githubLink}
              onChange={handleChange}
              className="input-style text-sm sm:text-base"
            />
            <input
              type="text"
              name="liveDemoLink"
              placeholder="Live Demo URL (optional)"
              value={formData.liveDemoLink}
              onChange={handleChange}
              className="input-style text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Project Cover Image (optional)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="input-style text-sm"
            />
          </div>

          {preview && (
            <div className="w-full bg-slate-100 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
              <img
                src={preview}
                alt="Preview"
                className="w-full max-h-48 object-contain"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate("/projects")}
              className="w-full sm:w-1/3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`w-full sm:w-2/3 py-2.5 rounded-xl font-semibold transition text-sm sm:text-base ${
                loading
                  ? "bg-slate-400 cursor-not-allowed text-white"
                  : "bg-gradient-to-r from-indigo-600 to-cyan-500 text-white hover:opacity-95 shadow-md"
              }`}
            >
              {loading ? "Creating..." : "Publish Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateProject;
