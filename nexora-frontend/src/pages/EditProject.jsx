import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ProjectForm from "../components/ProjectForm";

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
  }, [projectId]);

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
      navigate(`/projects/${projectId}`);
    } catch (err) {
      showToast(err.response?.data || "Update failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProjectForm
      heading="Edit Project"
      subtitle="Update your project details, links, or cover image"
      submitLabel="Update Project"
      submittingLabel="Updating..."
      formData={formData}
      setFormData={setFormData}
      preview={preview}
      setPreview={setPreview}
      setImage={setImage}
      loading={loading}
      onSubmit={handleUpdate}
      onCancel={() => navigate(`/projects/${projectId}`)}
      onError={(msg) => showToast(msg, "error")}
    />
  );
}

export default EditProject;
