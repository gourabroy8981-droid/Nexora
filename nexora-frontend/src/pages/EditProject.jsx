import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";

function EditProject() {
  const { projectId } = useParams();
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

  useEffect(() => {
    fetchProject();
  }, []);

  const fetchProject = async () => {
    try {
      const res = await API.get(`/projects/${projectId}`);
      setFormData({
        title: res.data.title || "",
        description: res.data.description || "",
        techStack: res.data.techStack || "",
        githubLink: res.data.githubLink || "",
        liveDemoLink: res.data.liveDemoLink || "",
      });
      if (res.data.image) {
        setPreview(resolveImageUrl(res.data.image));
      }
    } catch (err) {
      showToast("Failed to load project", "error");
      navigate("/projects");
    }
  };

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

  const handleUpdate = async (e) => {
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

      await API.put(`/projects/${projectId}`, data);
      showToast("Project updated successfully!", "success");
      navigate("/projects");
    } catch (err) {
      showToast(err.response?.data || "Update failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090D16] px-4 py-8 transition-colors">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-lg">
        <h2 className="text-xl sm:text-2xl font-bold mb-6 text-center text-slate-900 dark:text-white">
          ✏️ Edit Project
        </h2>

        <form onSubmit={handleUpdate} className="space-y-4">
          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleChange}
            placeholder="Project Title"
            required
            className="input-style text-sm sm:text-base"
          />

          <textarea
            name="description"
            value={formData.description}
            onChange={handleChange}
            placeholder="Project Description"
            required
            rows="3"
            className="input-style resize-none text-sm sm:text-base"
          />

          <input
            type="text"
            name="techStack"
            value={formData.techStack}
            onChange={handleChange}
            placeholder="Tech Stack"
            required
            className="input-style text-sm sm:text-base"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              name="githubLink"
              value={formData.githubLink}
              onChange={handleChange}
              placeholder="GitHub Link"
              className="input-style text-sm sm:text-base"
            />
            <input
              type="text"
              name="liveDemoLink"
              value={formData.liveDemoLink}
              onChange={handleChange}
              placeholder="Live Demo"
              className="input-style text-sm sm:text-base"
            />
          </div>

          <input
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="input-style text-sm"
          />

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
                  : "bg-gradient-to-r from-amber-500 to-yellow-500 text-black hover:opacity-95 shadow-md"
              }`}
            >
              {loading ? "Updating..." : "Update Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default EditProject;
