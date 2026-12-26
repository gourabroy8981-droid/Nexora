import { useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import ProjectForm from "../components/ProjectForm";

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
    <ProjectForm
      heading="Create Project"
      subtitle="Share what you are building with the community"
      submitLabel="Publish Project"
      submittingLabel="Creating..."
      formData={formData}
      setFormData={setFormData}
      preview={preview}
      setPreview={setPreview}
      setImage={setImage}
      loading={loading}
      onSubmit={handleSubmit}
      onCancel={() => navigate("/projects")}
      onError={(msg) => showToast(msg, "error")}
    />
  );
}

export default CreateProject;
