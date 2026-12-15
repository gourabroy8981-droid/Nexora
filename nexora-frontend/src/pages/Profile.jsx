import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useToast } from "../context/ToastContext";

function Profile() {
    const token = localStorage.getItem("token");
    const decoded = jwtDecode(token);
    const { showToast } = useToast();

    const [profile, setProfile] = useState(null);
    const [projects, setProjects] = useState([]);
    const [userPosts, setUserPosts] = useState([]);
    const [profileTab, setProfileTab] = useState("projects");
    const [skills, setSkills] = useState([]);
    const [newSkillName, setNewSkillName] = useState("");
    const [newSkillLevel, setNewSkillLevel] = useState(3);
    const [isFollowing, setIsFollowing] = useState(false);
    const [followModal, setFollowModal] = useState({ open: false, title: "", users: [] });

    // ✅ STATES
    const [mobile, setMobile] = useState("");
    const [bio, setBio] = useState("");
    const [githubLink, setGithubLink] = useState("");
    const [portfolioLink, setPortfolioLink] = useState("");
    const [image, setImage] = useState(null);
    const [preview, setPreview] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [currentUserId, setCurrentUserId] = useState(null);
    const [loggedInUserId, setLoggedInUserId] = useState(null);

    const navigate = useNavigate();
    const { userId } = useParams();

    useEffect(() => {
        fetchProfile();
    }, [userId]);

    useEffect(() => {
        fetchProjects();
        fetchUserPosts();
        fetchSkills();
    }, [currentUserId]);

    const fetchProfile = async () => {
        try {
            const token = localStorage.getItem("token");
            const decoded = jwtDecode(token);
            const email = decoded.sub;

            const userRes = await API.get(`/users/email/${email}`);
            const loggedInId = userRes.data.id;
            setLoggedInUserId(loggedInId);

            const targetId = userId || loggedInId;
            const response = await API.get(`/users/${targetId}/profile`);

            setProfile(response.data);
            setCurrentUserId(response.data.id);
            setIsFollowing(response.data.followingUser || false);
            setMobile(response.data.mobile || "");
            setBio(response.data.bio || "");
            setGithubLink(response.data.githubLink || "");
            setPortfolioLink(response.data.portfolioLink || "");
        } catch (err) {
            console.error(err);
            navigate("/");
        }
    };

    const fetchProjects = async () => {
        try {
            if (!currentUserId) return;
            const response = await API.get(`/projects/user/${currentUserId}`);
            setProjects(response.data);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchUserPosts = async () => {
        try {
            if (!currentUserId) return;
            const response = await API.get(`/posts/user/${currentUserId}`);
            setUserPosts(response.data || []);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchSkills = async () => {
        try {
            if (!currentUserId) return;
            const response = await API.get(`/skills/user/${currentUserId}`);
            setSkills(response.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleAddSkill = async (e) => {
        e.preventDefault();
        if (!newSkillName.trim()) return;
        try {
            const res = await API.post("/skills", {
                skillName: newSkillName.trim(),
                proficiencyLevel: Number(newSkillLevel),
            });
            setSkills((prev) => {
                const exists = prev.some((s) => s.skillId === res.data.skillId);
                return exists
                    ? prev.map((s) => (s.skillId === res.data.skillId ? res.data : s))
                    : [...prev, res.data];
            });
            setNewSkillName("");
            setNewSkillLevel(3);
        } catch (err) {
            alert(err.response?.data || "Failed to add skill");
        }
    };

    const handleRemoveSkill = async (skillId) => {
        try {
            await API.delete(`/skills/${skillId}`);
            setSkills((prev) => prev.filter((s) => s.skillId !== skillId));
        } catch (err) {
            alert(err.response?.data || "Failed to remove skill");
        }
    };

    const handleToggleEndorse = async (skillId) => {
        try {
            const res = await API.post(`/skills/${currentUserId}/endorse/${skillId}`);
            setSkills((prev) =>
                prev.map((s) => (s.skillId === skillId ? res.data : s))
            );
            fetchProfile();
        } catch (err) {
            alert(err.response?.data || "Failed to update endorsement");
        }
    };

    const handleFollowToggle = async () => {
        try {
            const followerId = loggedInUserId;
            if (followerId.toString() === currentUserId.toString()) return;

            if (isFollowing) {
                await API.delete(`/users/${followerId}/unfollow/${currentUserId}`);
                setIsFollowing(false);
                setProfile((prev) => ({ ...prev, followers: prev.followers - 1 }));
            } else {
                await API.post(`/users/${followerId}/follow/${currentUserId}`);
                setIsFollowing(true);
                setProfile((prev) => ({ ...prev, followers: prev.followers + 1 }));
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        setImage(file);
        setPreview(URL.createObjectURL(file));
    };

    const handleUpdateProfile = async () => {
        try {
            const formData = new FormData();
            formData.append("mobile", mobile);
            formData.append("bio", bio);
            formData.append("githubLink", githubLink);
            formData.append("portfolioLink", portfolioLink);
            if (image) formData.append("file", image);

            await API.put("/users/profile", formData);
            await fetchProfile();
            window.dispatchEvent(new Event("profileUpdated"));
            showToast("Profile updated!", "success");
            setImage(null);
            setPreview(null);
            setIsEditing(false);
        } catch (err) {
            console.error("ERROR:", err);
            showToast(err.response?.data || "Profile update failed", "error");
        }
    };

    const openFollowModal = async (type) => {
        try {
            const res = await API.get(`/users/${currentUserId}/${type}`);
            setFollowModal({
                open: true,
                title: type === "followers" ? "Followers" : "Following",
                users: res.data || [],
            });
        } catch (err) {
            showToast("Failed to load connections", "error");
        }
    };

    const getBadgeColor = (badge) => {
        switch (badge) {
            case "GOLD": return "text-yellow-500 dark:text-yellow-400 font-bold";
            case "SILVER": return "text-gray-400 dark:text-gray-300 font-bold";
            case "BRONZE": return "text-orange-500 dark:text-orange-400 font-bold";
            default: return "text-slate-400";
        }
    };

    if (!profile)
        return (
            <div className="h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0F172A]">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-blue-600"></div>
            </div>
        );

    return (
        <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 md:py-8 px-4 sm:px-6 transition-colors duration-200">

            <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">

                {/* HEADER CARD */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">

                    <div className="h-32 sm:h-40 bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500"></div>

                    <div className="px-5 sm:px-8 pb-6 sm:pb-8">

                        <div className="relative flex flex-col sm:flex-row sm:justify-between items-start sm:items-end gap-4">

                            {/* Profile Image */}
                            <div className="-mt-12 sm:-mt-16 relative">
                                <img
                                    src={preview ? preview : resolveImageUrl(profile?.profileImage) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.name || "U")}&background=4f46e5&color=fff`}
                                    alt="profile"
                                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-white dark:border-[#111827] shadow-md"
                                />
                            </div>

                            {/* Buttons */}
                            <div className="flex flex-wrap gap-2">

                                {loggedInUserId !== currentUserId && (
                                    <>
                                        <button
                                            onClick={handleFollowToggle}
                                            className={`px-5 py-1.5 rounded-full text-sm font-semibold transition ${
                                                isFollowing
                                                    ? "border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                            }`}
                                        >
                                            {isFollowing ? "Following ✓" : "Connect"}
                                        </button>
                                        <button
                                            onClick={() => navigate(`/chat/${currentUserId}`)}
                                            className="px-5 py-1.5 rounded-full text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-black transition"
                                        >
                                            💬 Message
                                        </button>
                                    </>
                                )}

                                {loggedInUserId === currentUserId && (
                                    <button
                                        onClick={() => setIsEditing(!isEditing)}
                                        className="px-5 py-1.5 border border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-full text-sm font-semibold transition"
                                    >
                                        {isEditing ? "Cancel" : "Edit Profile"}
                                    </button>
                                )}

                            </div>
                        </div>

                        {/* INFO */}
                        <div className="mt-4">
                            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                                {profile.name}
                            </h2>

                            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-1">
                                {profile.bio || "Software Engineer | Developer"}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                                <span>📱 {profile.mobile || "No contact info"}</span>
                                <span>•</span>
                                <button
                                    type="button"
                                    onClick={() => openFollowModal("followers")}
                                    className="hover:underline text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold"
                                >
                                    {profile.followers} followers
                                </button>
                                <span>•</span>
                                <button
                                    type="button"
                                    onClick={() => openFollowModal("following")}
                                    className="hover:underline text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold"
                                >
                                    {profile.following} connections
                                </button>
                            </div>

                            {(profile.githubLink || profile.portfolioLink) && (
                                <div className="flex flex-wrap gap-3 mt-3 text-xs sm:text-sm">
                                    {profile.githubLink && (
                                        <a
                                            href={profile.githubLink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3 py-1 rounded-full bg-slate-800 text-white hover:bg-slate-700 transition"
                                        >
                                            🐙 GitHub
                                        </a>
                                    )}
                                    {profile.portfolioLink && (
                                        <a
                                            href={profile.portfolioLink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3 py-1 rounded-full bg-indigo-600 text-white hover:bg-indigo-500 transition"
                                        >
                                            🌐 Portfolio
                                        </a>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* EDIT FORM */}
                        {isEditing && (
                            <div className="mt-4 sm:mt-6 p-4 sm:p-6 border dark:border-gray-700 rounded-xl space-y-3 sm:space-y-4">

                                <input type="file" onChange={handleImageChange} className="dark:text-gray-200" />

                                <input
                                    type="text"
                                    value={mobile}
                                    onChange={(e) => setMobile(e.target.value)}
                                    placeholder="Mobile"
                                    className="input-style py-2 text-sm sm:text-base"
                                />

                                <input
                                    type="url"
                                    value={githubLink}
                                    onChange={(e) => setGithubLink(e.target.value)}
                                    placeholder="GitHub URL (https://github.com/...)"
                                    className="input-style py-2 text-sm sm:text-base"
                                />

                                <input
                                    type="url"
                                    value={portfolioLink}
                                    onChange={(e) => setPortfolioLink(e.target.value)}
                                    placeholder="Portfolio URL (https://...)"
                                    className="input-style py-2 text-sm sm:text-base"
                                />

                                <textarea
                                    value={bio}
                                    onChange={(e) => setBio(e.target.value)}
                                    placeholder="About"
                                    className="input-style py-2 text-sm sm:text-base"
                                />

                                <button
                                    onClick={handleUpdateProfile}
                                    className="w-full sm:w-auto px-6 py-2 bg-blue-600 text-white rounded-lg text-sm"
                                >
                                    Save
                                </button>

                            </div>
                        )}

                    </div>
                </div>

                {/* STATS */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                        <Stat label="DevScore" value={profile.devScore} />
                        <Stat label="Badge" value={profile.badge} />
                        <Stat label="Rank" value={`#${profile.rank}`} />
                        <Stat label="Likes" value={profile.totalLikesReceived} />
                    </div>
                </div>

                {/* SKILLS & ENDORSEMENTS */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                            ⚡ Skills & Endorsements
                        </h3>
                    </div>

                    {loggedInUserId === currentUserId && (
                        <form onSubmit={handleAddSkill} className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                placeholder="Add skill (e.g. Java, React, Docker)"
                                value={newSkillName}
                                onChange={(e) => setNewSkillName(e.target.value)}
                                className="input-style py-2 text-sm flex-1"
                            />
                            <select
                                value={newSkillLevel}
                                onChange={(e) => setNewSkillLevel(Number(e.target.value))}
                                className="input-style py-2 text-sm sm:w-44"
                            >
                                <option value={1}>Level 1 - Beginner</option>
                                <option value={2}>Level 2 - Basic</option>
                                <option value={3}>Level 3 - Intermediate</option>
                                <option value={4}>Level 4 - Advanced</option>
                                <option value={5}>Level 5 - Expert</option>
                            </select>
                            <button
                                type="submit"
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                            >
                                + Add Skill
                            </button>
                        </form>
                    )}

                    {skills.length === 0 ? (
                        <p className="text-sm text-slate-600 dark:text-slate-400">No skills added yet</p>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {skills.map((s) => (
                                <div
                                    key={s.skillId}
                                    className="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#24313E] flex items-center justify-between gap-3"
                                >
                                    <div>
                                        <p className="font-semibold text-sm text-gray-800 dark:text-white">
                                            {s.skillName}
                                        </p>
                                        <p className="text-xs text-yellow-500 mt-0.5">
                                            {"★".repeat(s.proficiencyLevel || 1)}
                                            {"☆".repeat(Math.max(0, 5 - (s.proficiencyLevel || 1)))}
                                            <span className="text-gray-500 dark:text-gray-400 ml-2">
                                                • {s.endorsements} {s.endorsements === 1 ? "endorsement" : "endorsements"}
                                            </span>
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {loggedInUserId !== currentUserId && (
                                            <button
                                                onClick={() => handleToggleEndorse(s.skillId)}
                                                className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                                                    s.endorsedByCurrentUser
                                                        ? "bg-green-600 text-white"
                                                        : "bg-blue-600 hover:bg-blue-700 text-white"
                                                }`}
                                            >
                                                {s.endorsedByCurrentUser ? "✓ Endorsed" : "👍 Endorse"}
                                            </button>
                                        )}

                                        {loggedInUserId === currentUserId && (
                                            <button
                                                onClick={() => handleRemoveSkill(s.skillId)}
                                                className="text-red-500 hover:text-red-600 text-sm px-2 py-1"
                                                title="Remove skill"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* PROJECTS & POSTS TABS */}
                <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <button
                            onClick={() => setProfileTab("projects")}
                            className={`px-4 py-1.5 rounded-xl text-sm font-bold transition ${
                                profileTab === "projects"
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                        >
                            🚀 Projects ({projects.length})
                        </button>
                        <button
                            onClick={() => setProfileTab("posts")}
                            className={`px-4 py-1.5 rounded-xl text-sm font-bold transition ${
                                profileTab === "posts"
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                        >
                            📸 Posts & Reels ({userPosts.length})
                        </button>
                    </div>

                    {profileTab === "projects" ? (
                        projects.length === 0 ? (
                            <p className="text-center text-slate-400 text-sm py-4">
                                No projects yet
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                                {projects.map((project) => (
                                    <div
                                        key={project.id}
                                        onClick={() => navigate(`/projects/${project.id}`)}
                                        className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm hover:shadow-md cursor-pointer transition"
                                    >
                                        <div className="h-44 sm:h-48 bg-slate-100 dark:bg-slate-950/70 flex items-center justify-center overflow-hidden">
                                            {project.image ? (
                                                <img
                                                    src={resolveImageUrl(project.image)}
                                                    alt={project.title}
                                                    className="w-full h-full object-contain"
                                                />
                                            ) : (
                                                <div className="flex items-center justify-center h-full text-slate-400 text-sm">
                                                    No Image
                                                </div>
                                            )}
                                        </div>
                                        <div className="p-3 sm:p-4">
                                            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                                {project.title}
                                            </h4>
                                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                                                {project.description}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    ) : userPosts.length === 0 ? (
                        <p className="text-center text-slate-400 text-sm py-4">
                            No posts or reels yet
                        </p>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {userPosts.map((post) => {
                                const src = resolveImageUrl(post.mediaUrl);
                                return (
                                    <div
                                        key={post.id}
                                        onClick={() => navigate("/posts")}
                                        className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden cursor-pointer hover:shadow-md transition"
                                    >
                                        <div className="h-48 bg-slate-950 flex items-center justify-center overflow-hidden">
                                            {src && post.mediaType === "IMAGE" ? (
                                                <img src={src} alt={post.caption || "Post"} className="w-full h-full object-cover" />
                                            ) : src && post.mediaType === "VIDEO" ? (
                                                <video src={src} muted preload="metadata" className="w-full h-full object-cover" />
                                            ) : (
                                                <span className="text-slate-400 text-xs px-4 text-center line-clamp-3">
                                                    {post.caption}
                                                </span>
                                            )}
                                        </div>
                                        <div className="p-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                                            <span className="truncate font-semibold">{post.caption || post.mediaType}</span>
                                            <span className="shrink-0 ml-2">❤️ {post.likeCount || 0}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

            </div>

            {followModal.open && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white dark:bg-[#1B2733] border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-xl">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white">
                                {followModal.title}
                            </h3>
                            <button
                                onClick={() => setFollowModal({ open: false, title: "", users: [] })}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-xl"
                            >
                                ✕
                            </button>
                        </div>

                        {followModal.users.length === 0 ? (
                            <p className="text-sm text-gray-400 py-4 text-center">No users found.</p>
                        ) : (
                            <div className="space-y-2 max-h-80 overflow-y-auto">
                                {followModal.users.map((u) => {
                                    const avatarUrl = resolveImageUrl(u.profileImage);
                                    return (
                                    <div
                                        key={u.id}
                                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-[#24313E]"
                                    >
                                        <div
                                            onClick={() => {
                                                setFollowModal({ open: false, title: "", users: [] });
                                                navigate(`/profile/${u.id}`);
                                            }}
                                            className="flex items-center gap-3 min-w-0 cursor-pointer"
                                        >
                                            {avatarUrl ? (
                                                <img
                                                    src={avatarUrl}
                                                    alt={u.name}
                                                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0 text-sm">
                                                    {u.name?.charAt(0)?.toUpperCase()}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-gray-800 dark:text-white truncate hover:text-indigo-400">
                                                    {u.name}
                                                </p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                                    ⚡ {u.devScore} • {u.badge}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex gap-2 shrink-0">
                                            <button
                                                onClick={() => {
                                                    setFollowModal({ open: false, title: "", users: [] });
                                                    navigate(`/profile/${u.id}`);
                                                }}
                                                className="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold"
                                            >
                                                View
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setFollowModal({ open: false, title: "", users: [] });
                                                    navigate(`/chat/${u.id}`);
                                                }}
                                                className="px-3 py-1 bg-emerald-500 text-white rounded-lg text-xs font-semibold"
                                            >
                                                Chat
                                            </button>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

/* REUSABLE UI COMPONENTS */

function Stat({ label, value, highlight, customClass }) {
    return (
        <div className="p-4 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-center hover:bg-slate-100 dark:hover:bg-slate-800 transition duration-200">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">{label}</p>
            <p className={`text-xl font-black ${highlight ? "text-indigo-600 dark:text-indigo-400" : "text-slate-900 dark:text-slate-100"} ${customClass || ""}`}>
                {value}
            </p>
        </div>
    );
}

export default Profile;