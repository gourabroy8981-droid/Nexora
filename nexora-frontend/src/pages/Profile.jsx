import { useEffect, useMemo, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useToast } from "../context/ToastContext";
import {
    Award,
    Bookmark,
    Calendar,
    Camera,
    Check,
    CheckCircle2,
    Edit3,
    ExternalLink,
    Film,
    Globe,
    Heart,
    Loader2,
    MessageSquare,
    Plus,
    Rocket,
    Share2,
    Smartphone,
    Sparkles,
    ThumbsUp,
    Trash2,
    UserCheck,
    UserPlus,
    Users,
    X,
    Zap,
} from "lucide-react";

const PROFICIENCY_LABELS = {
    1: "Beginner",
    2: "Basic",
    3: "Intermediate",
    4: "Advanced",
    5: "Expert",
};

const BANNER_THEMES = {
    indigo: {
        label: "Indigo Pulse",
        gradient: "from-indigo-600 via-purple-600 to-cyan-500",
    },
    emerald: {
        label: "Emerald Mint",
        gradient: "from-emerald-600 via-teal-500 to-cyan-500",
    },
    sunset: {
        label: "Sunset Glow",
        gradient: "from-orange-500 via-rose-500 to-purple-600",
    },
    ocean: {
        label: "Deep Ocean",
        gradient: "from-blue-700 via-indigo-600 to-sky-400",
    },
    midnight: {
        label: "Midnight Slate",
        gradient: "from-slate-900 via-indigo-950 to-slate-800",
    },
    rose: {
        label: "Rose Quartz",
        gradient: "from-pink-600 via-rose-500 to-amber-500",
    },
};

const AVAILABILITY_META = {
    OPEN_TO_WORK: {
        label: "Open to Work",
        classes: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
        dot: "bg-emerald-500",
    },
    BUILDING: {
        label: "Building",
        classes: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30",
        dot: "bg-indigo-500",
    },
    OPEN_TO_COLLAB: {
        label: "Open to Collab",
        classes: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30",
        dot: "bg-cyan-500",
    },
};

const SUGGESTED_SKILLS = [
    "React",
    "Java",
    "Spring Boot",
    "TypeScript",
    "Python",
    "Docker",
    "SQL",
    "Node.js",
    "Tailwind CSS",
    "MongoDB",
];

function extractGithubUsername(url) {
    if (!url) return null;
    const match = url.trim().match(/^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9-]+)(?:\/.*)?$/i);
    return match ? match[1] : null;
}

function formatMemberSince(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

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

function Profile() {
    const { showToast } = useToast();
    const navigate = useNavigate();
    const { userId } = useParams();

    const [profile, setProfile] = useState(null);
    const [projects, setProjects] = useState([]);
    const [bookmarkedProjects, setBookmarkedProjects] = useState([]);
    const [userPosts, setUserPosts] = useState([]);
    const [profileTab, setProfileTab] = useState("projects");
    const [skills, setSkills] = useState([]);
    const [newSkillName, setNewSkillName] = useState("");
    const [newSkillLevel, setNewSkillLevel] = useState(3);
    const [isFollowing, setIsFollowing] = useState(false);
    const [followModal, setFollowModal] = useState({ open: false, title: "", users: [] });
    const [githubStats, setGithubStats] = useState(null);

    // Edit profile modal states
    const [mobile, setMobile] = useState("");
    const [bio, setBio] = useState("");
    const [headline, setHeadline] = useState("");
    const [availabilityStatus, setAvailabilityStatus] = useState("NONE");
    const [bannerTheme, setBannerTheme] = useState("indigo");
    const [githubLink, setGithubLink] = useState("");
    const [portfolioLink, setPortfolioLink] = useState("");
    const [image, setImage] = useState(null);
    const [preview, setPreview] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);

    const [currentUserId, setCurrentUserId] = useState(null);
    const [loggedInUserId, setLoggedInUserId] = useState(null);

    const isOwnProfile = Boolean(loggedInUserId && currentUserId && loggedInUserId === currentUserId);

    useEffect(() => {
        setProfile(null);
        setGithubStats(null);
        setProfileTab("projects");
        setIsEditing(false);
        fetchProfile();
    }, [userId]);

    useEffect(() => {
        if (!currentUserId) return;
        fetchProjects();
        fetchUserPosts();
        fetchSkills();
    }, [currentUserId]);

    useEffect(() => {
        if (isOwnProfile) {
            fetchBookmarkedProjects();
        } else {
            setBookmarkedProjects([]);
        }
    }, [isOwnProfile]);

    useEffect(() => {
        const username = extractGithubUsername(profile?.githubLink);
        if (!username) {
            setGithubStats(null);
            return;
        }
        let cancelled = false;
        fetch(`https://api.github.com/users/${encodeURIComponent(username)}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!cancelled && data && data.login) {
                    setGithubStats({
                        login: data.login,
                        publicRepos: data.public_repos ?? 0,
                        followers: data.followers ?? 0,
                        following: data.following ?? 0,
                        htmlUrl: data.html_url,
                    });
                }
            })
            .catch(() => {
                if (!cancelled) setGithubStats(null);
            });
        return () => {
            cancelled = true;
        };
    }, [profile?.githubLink]);

    const fetchProfile = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) {
                navigate("/login");
                return;
            }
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
            setHeadline(response.data.headline || "");
            setAvailabilityStatus(response.data.availabilityStatus || "NONE");
            setBannerTheme(response.data.bannerTheme || "indigo");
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
            setProjects(response.data || []);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchBookmarkedProjects = async () => {
        try {
            const response = await API.get("/projects/bookmarked");
            setBookmarkedProjects(response.data || []);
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
            setSkills(response.data || []);
        } catch (err) {
            console.error(err);
        }
    };

    const addSkillByName = async (skillName, proficiencyLevel = 3) => {
        const trimmed = skillName.trim();
        if (!trimmed) return;
        try {
            const res = await API.post("/skills", {
                skillName: trimmed,
                proficiencyLevel: Number(proficiencyLevel),
            });
            setSkills((prev) => {
                const exists = prev.some((s) => s.skillId === res.data.skillId);
                return exists
                    ? prev.map((s) => (s.skillId === res.data.skillId ? res.data : s))
                    : [...prev, res.data];
            });
            setNewSkillName("");
            setNewSkillLevel(3);
            showToast("Skill saved", "success");
        } catch (err) {
            showToast(err.response?.data || "Failed to add skill", "error");
        }
    };

    const handleAddSkill = async (e) => {
        e.preventDefault();
        await addSkillByName(newSkillName, newSkillLevel);
    };

    const handleRemoveSkill = async (skillId) => {
        try {
            await API.delete(`/skills/${skillId}`);
            setSkills((prev) => prev.filter((s) => s.skillId !== skillId));
            showToast("Skill removed", "success");
        } catch (err) {
            showToast(err.response?.data || "Failed to remove skill", "error");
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
            showToast(err.response?.data || "Failed to update endorsement", "error");
        }
    };

    const handleFollowToggle = async () => {
        try {
            const followerId = loggedInUserId;
            if (!followerId || !currentUserId) return;
            if (followerId.toString() === currentUserId.toString()) return;

            if (isFollowing) {
                await API.delete(`/users/${followerId}/unfollow/${currentUserId}`);
                setIsFollowing(false);
                setProfile((prev) => ({ ...prev, followers: Math.max(0, (prev.followers || 0) - 1) }));
                showToast("Unfollowed user", "info");
            } else {
                await API.post(`/users/${followerId}/follow/${currentUserId}`);
                setIsFollowing(true);
                setProfile((prev) => ({ ...prev, followers: (prev.followers || 0) + 1 }));
                showToast("Connected!", "success");
            }
        } catch (err) {
            console.error(err);
            showToast("Failed to update connection", "error");
        }
    };

    const handleShareProfile = async () => {
        const shareUrl = currentUserId
            ? `${window.location.origin}/profile/${currentUserId}`
            : window.location.href;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedLink(true);
            showToast("Profile link copied!", "success");
            setTimeout(() => setCopiedLink(false), 2000);
        } catch {
            showToast("Could not copy profile link", "error");
        }
    };

    const openEditModal = () => {
        setMobile(profile?.mobile || "");
        setBio(profile?.bio || "");
        setHeadline(profile?.headline || "");
        setAvailabilityStatus(profile?.availabilityStatus || "NONE");
        setBannerTheme(profile?.bannerTheme || "indigo");
        setGithubLink(profile?.githubLink || "");
        setPortfolioLink(profile?.portfolioLink || "");
        setImage(null);
        setPreview(null);
        setIsEditing(true);
    };

    const closeEditModal = () => {
        if (preview) URL.revokeObjectURL(preview);
        setImage(null);
        setPreview(null);
        setIsEditing(false);
    };

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (preview) URL.revokeObjectURL(preview);
        setImage(file);
        setPreview(URL.createObjectURL(file));
    };

    const handleUpdateProfile = async (e) => {
        e?.preventDefault();
        if (savingProfile) return;
        setSavingProfile(true);
        try {
            const formData = new FormData();
            formData.append("mobile", mobile);
            formData.append("bio", bio);
            formData.append("headline", headline);
            formData.append("availabilityStatus", availabilityStatus);
            formData.append("bannerTheme", bannerTheme);
            formData.append("githubLink", githubLink);
            formData.append("portfolioLink", portfolioLink);
            if (image) formData.append("file", image);

            await API.put("/users/profile", formData);
            await fetchProfile();
            window.dispatchEvent(new Event("profileUpdated"));
            showToast("Profile updated!", "success");
            closeEditModal();
        } catch (err) {
            console.error("ERROR:", err);
            showToast(err.response?.data || "Profile update failed", "error");
        } finally {
            setSavingProfile(false);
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
            case "GOLD":
                return "text-amber-500 dark:text-amber-400";
            case "SILVER":
                return "text-slate-500 dark:text-slate-300";
            case "BRONZE":
                return "text-orange-500 dark:text-orange-400";
            default:
                return "text-slate-500 dark:text-slate-400";
        }
    };

    const completionChecks = useMemo(() => {
        if (!profile) return { percent: 0, items: [] };
        const items = [
            { key: "photo", label: "Profile Photo", done: Boolean(profile.profileImage), action: "edit" },
            { key: "headline", label: "Developer Headline", done: Boolean(profile.headline?.trim()), action: "edit" },
            { key: "bio", label: "Bio", done: Boolean(profile.bio?.trim()), action: "edit" },
            { key: "mobile", label: "Contact Info", done: Boolean(profile.mobile?.trim()), action: "edit" },
            {
                key: "links",
                label: "GitHub or Portfolio",
                done: Boolean(profile.githubLink?.trim() || profile.portfolioLink?.trim()),
                action: "edit",
            },
            { key: "skills", label: "3+ Skills", done: skills.length >= 3, action: "skills" },
        ];
        const doneCount = items.filter((i) => i.done).length;
        return {
            percent: Math.round((doneCount / items.length) * 100),
            items,
        };
    }, [profile, skills]);

    const maxEndorsements = useMemo(() => {
        return skills.reduce((max, s) => Math.max(max, s.endorsements || 0), 0);
    }, [skills]);

    const availableSuggestions = useMemo(() => {
        const existing = new Set(skills.map((s) => s.skillName?.toLowerCase()));
        return SUGGESTED_SKILLS.filter((chip) => !existing.has(chip.toLowerCase()));
    }, [skills]);

    if (!profile) {
        return <ProfileSkeleton />;
    }

    const activeBanner = BANNER_THEMES[profile.bannerTheme] || BANNER_THEMES.indigo;
    const activeAvailability = AVAILABILITY_META[profile.availabilityStatus];
    const memberSince = formatMemberSince(profile.createdAt);

    const avatarSrc =
        resolveImageUrl(profile?.profileImage) ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.name || "U")}&background=4f46e5&color=fff`;

    const modalAvatarSrc =
        preview ||
        resolveImageUrl(profile?.profileImage) ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.name || "U")}&background=4f46e5&color=fff`;

    const activeProjectList = profileTab === "saved" ? bookmarkedProjects : projects;

    return (
        <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 md:py-8 px-4 sm:px-6 transition-colors duration-200">
            <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
                {/* HEADER CARD */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className={`h-32 sm:h-40 bg-gradient-to-r ${activeBanner.gradient} transition-all duration-300`} />

                    <div className="px-5 sm:px-8 pb-6 sm:pb-8">
                        <div className="relative flex flex-col sm:flex-row sm:justify-between items-start sm:items-end gap-4">
                            {/* Profile Image */}
                            <div className="-mt-12 sm:-mt-16 relative">
                                <img
                                    src={avatarSrc}
                                    alt={profile.name}
                                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-white dark:border-[#111827] shadow-md bg-slate-100 dark:bg-slate-800"
                                />
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center gap-2">
                                {!isOwnProfile && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={handleFollowToggle}
                                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                                                isFollowing
                                                    ? "border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                                    : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                                            }`}
                                        >
                                            {isFollowing ? (
                                                <>
                                                    <UserCheck className="w-4 h-4" />
                                                    Following
                                                </>
                                            ) : (
                                                <>
                                                    <UserPlus className="w-4 h-4" />
                                                    Connect
                                                </>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => navigate(`/chat/${currentUserId}`)}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition shadow-sm"
                                        >
                                            <MessageSquare className="w-4 h-4" />
                                            Message
                                        </button>
                                    </>
                                )}

                                {isOwnProfile && (
                                    <button
                                        type="button"
                                        onClick={openEditModal}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 border border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl text-sm font-semibold transition"
                                    >
                                        <Edit3 className="w-4 h-4" />
                                        Edit Profile
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handleShareProfile}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-sm font-semibold transition"
                                    title="Copy profile link"
                                >
                                    {copiedLink ? (
                                        <>
                                            <Check className="w-4 h-4 text-emerald-500" />
                                            Copied
                                        </>
                                    ) : (
                                        <>
                                            <Share2 className="w-4 h-4" />
                                            Share
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* INFO */}
                        <div className="mt-4">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                                    {profile.name}
                                </h2>
                                {activeAvailability && (
                                    <span
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${activeAvailability.classes}`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full ${activeAvailability.dot}`} />
                                        {activeAvailability.label}
                                    </span>
                                )}
                            </div>

                            {profile.headline && (
                                <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                                    {profile.headline}
                                </p>
                            )}

                            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-1.5">
                                {profile.bio || "Software Engineer | Developer"}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                                {profile.mobile && (
                                    <>
                                        <span className="inline-flex items-center gap-1.5">
                                            <Smartphone className="w-4 h-4 text-slate-400" />
                                            {profile.mobile}
                                        </span>
                                        <span className="text-slate-300 dark:text-slate-700">•</span>
                                    </>
                                )}
                                <button
                                    type="button"
                                    onClick={() => openFollowModal("followers")}
                                    className="inline-flex items-center gap-1 hover:underline text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold"
                                >
                                    <Users className="w-4 h-4 text-indigo-500" />
                                    {profile.followers} followers
                                </button>
                                <span className="text-slate-300 dark:text-slate-700">•</span>
                                <button
                                    type="button"
                                    onClick={() => openFollowModal("following")}
                                    className="hover:underline text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold"
                                >
                                    {profile.following} connections
                                </button>
                                {memberSince && (
                                    <>
                                        <span className="text-slate-300 dark:text-slate-700">•</span>
                                        <span className="inline-flex items-center gap-1.5">
                                            <Calendar className="w-4 h-4 text-slate-400" />
                                            Joined {memberSince}
                                        </span>
                                    </>
                                )}
                            </div>

                            {(profile.githubLink || profile.portfolioLink) && (
                                <div className="flex flex-wrap gap-2.5 mt-3.5 text-xs sm:text-sm">
                                    {profile.githubLink && (
                                        <a
                                            href={profile.githubLink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-700 transition font-medium"
                                        >
                                            <GithubIcon className="w-4 h-4" />
                                            GitHub
                                        </a>
                                    )}
                                    {profile.portfolioLink && (
                                        <a
                                            href={profile.portfolioLink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition font-medium"
                                        >
                                            <Globe className="w-4 h-4" />
                                            Portfolio
                                        </a>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* PROFILE COMPLETION BAR (OWN PROFILE) */}
                {isOwnProfile && completionChecks.percent < 100 && (
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-indigo-500" />
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                    Profile Strength
                                </h3>
                            </div>
                            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                                {completionChecks.percent}% Complete
                            </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
                            <div
                                className="h-full bg-gradient-to-r from-indigo-600 to-cyan-500 rounded-full transition-all duration-500"
                                style={{ width: `${completionChecks.percent}%` }}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {completionChecks.items.map((item) => (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => {
                                        if (item.done) return;
                                        if (item.action === "edit") openEditModal();
                                        if (item.action === "skills") {
                                            document.getElementById("profile-skill-input")?.focus();
                                        }
                                    }}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                                        item.done
                                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 cursor-default"
                                            : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-500"
                                    }`}
                                >
                                    {item.done ? (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                        <Plus className="w-3.5 h-3.5 text-indigo-500" />
                                    )}
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* STATS + GITHUB LIVE CARD */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                    <div className={`${githubStats ? "lg:col-span-2" : "lg:col-span-3"} bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm`}>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                            <Stat label="DevScore" value={profile.devScore} highlight />
                            <Stat label="Badge" value={profile.badge} customClass={getBadgeColor(profile.badge)} />
                            <Stat label="Rank" value={`#${profile.rank}`} />
                            <Stat label="Likes" value={profile.totalLikesReceived} />
                        </div>
                    </div>

                    {githubStats && (
                        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                    <GithubIcon className="w-5 h-5 text-slate-900 dark:text-white" />
                                    <div>
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                            GitHub Activity
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            @{githubStats.login}
                                        </p>
                                    </div>
                                </div>
                                <a
                                    href={githubStats.htmlUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="Open GitHub Profile"
                                >
                                    <ExternalLink className="w-4 h-4" />
                                </a>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                                    <p className="text-base font-extrabold text-slate-900 dark:text-white">
                                        {githubStats.publicRepos}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Repos</p>
                                </div>
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                                    <p className="text-base font-extrabold text-slate-900 dark:text-white">
                                        {githubStats.followers}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Followers</p>
                                </div>
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                                    <p className="text-base font-extrabold text-slate-900 dark:text-white">
                                        {githubStats.following}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Following</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* SKILLS & ENDORSEMENTS */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                            <Zap className="w-5 h-5 text-amber-500" />
                            Skills & Endorsements
                        </h3>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {skills.length} {skills.length === 1 ? "skill" : "skills"} listed
                        </span>
                    </div>

                    {isOwnProfile && (
                        <div className="space-y-3">
                            <form onSubmit={handleAddSkill} className="flex flex-col sm:flex-row gap-2">
                                <input
                                    id="profile-skill-input"
                                    type="text"
                                    placeholder="Add skill (e.g. Java, React, Docker)"
                                    value={newSkillName}
                                    onChange={(e) => setNewSkillName(e.target.value)}
                                    className="input-style py-2 text-sm flex-1"
                                />
                                <select
                                    value={newSkillLevel}
                                    onChange={(e) => setNewSkillLevel(Number(e.target.value))}
                                    className="input-style py-2 text-sm sm:w-48"
                                >
                                    <option value={1}>Level 1 - Beginner</option>
                                    <option value={2}>Level 2 - Basic</option>
                                    <option value={3}>Level 3 - Intermediate</option>
                                    <option value={4}>Level 4 - Advanced</option>
                                    <option value={5}>Level 5 - Expert</option>
                                </select>
                                <button
                                    type="submit"
                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add Skill
                                </button>
                            </form>

                            {availableSuggestions.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Quick add:</span>
                                    {availableSuggestions.slice(0, 6).map((chip) => (
                                        <button
                                            key={chip}
                                            type="button"
                                            onClick={() => addSkillByName(chip, 3)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                                        >
                                            <Plus className="w-3 h-3" />
                                            {chip}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {skills.length === 0 ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                            No skills added yet.
                        </p>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {skills.map((s) => {
                                const level = Math.min(5, Math.max(1, Number(s.proficiencyLevel || 1)));
                                const widthPct = (level / 5) * 100;
                                const isTopSkill = maxEndorsements > 0 && (s.endorsements || 0) === maxEndorsements;
                                return (
                                    <div
                                        key={s.skillId}
                                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                                        {s.skillName}
                                                    </p>
                                                    {isTopSkill && (
                                                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                                                            Top Skill
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                                                    {PROFICIENCY_LABELS[level]} ({level}/5)
                                                </span>
                                            </div>

                                            <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mt-2">
                                                <div
                                                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full transition-all duration-300"
                                                    style={{ width: `${widthPct}%` }}
                                                />
                                            </div>

                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 inline-flex items-center gap-1">
                                                <Award className="w-3.5 h-3.5 text-amber-500" />
                                                {s.endorsements} {s.endorsements === 1 ? "endorsement" : "endorsements"}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            {!isOwnProfile && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleEndorse(s.skillId)}
                                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                                                        s.endorsedByCurrentUser
                                                            ? "bg-emerald-600 text-white"
                                                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                                    }`}
                                                >
                                                    {s.endorsedByCurrentUser ? (
                                                        <>
                                                            <Check className="w-3.5 h-3.5" />
                                                            Endorsed
                                                        </>
                                                    ) : (
                                                        <>
                                                            <ThumbsUp className="w-3.5 h-3.5" />
                                                            Endorse
                                                        </>
                                                    )}
                                                </button>
                                            )}

                                            {isOwnProfile && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveSkill(s.skillId)}
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                                                    title="Remove skill"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* PROJECTS, POSTS & SAVED TABS */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2 mb-5">
                        <button
                            type="button"
                            onClick={() => setProfileTab("projects")}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
                                profileTab === "projects"
                                    ? "bg-indigo-600 text-white shadow-sm"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                            }`}
                        >
                            <Rocket className="w-4 h-4" />
                            Projects ({projects.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setProfileTab("posts")}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
                                profileTab === "posts"
                                    ? "bg-indigo-600 text-white shadow-sm"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                            }`}
                        >
                            <Film className="w-4 h-4" />
                            Posts & Reels ({userPosts.length})
                        </button>
                        {isOwnProfile && (
                            <button
                                type="button"
                                onClick={() => setProfileTab("saved")}
                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition ${
                                    profileTab === "saved"
                                        ? "bg-indigo-600 text-white shadow-sm"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                }`}
                            >
                                <Bookmark className="w-4 h-4" />
                                Saved ({bookmarkedProjects.length})
                            </button>
                        )}
                    </div>

                    {profileTab === "projects" || profileTab === "saved" ? (
                        activeProjectList.length === 0 ? (
                            <p className="text-center text-slate-400 text-sm py-8">
                                {profileTab === "saved" ? "No bookmarked projects yet." : "No projects yet."}
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                                {activeProjectList.map((project) => {
                                    const tags = (project.techStack || "")
                                        .split(",")
                                        .map((t) => t.trim())
                                        .filter(Boolean);
                                    return (
                                        <div
                                            key={project.id}
                                            onClick={() => navigate(`/projects/${project.id}`)}
                                            className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm hover:shadow-md cursor-pointer transition flex flex-col"
                                        >
                                            <div className="h-44 sm:h-48 bg-slate-100 dark:bg-slate-950/70 flex items-center justify-center overflow-hidden relative">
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
                                                <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-900/75 text-white backdrop-blur-sm">
                                                    <Heart className="w-3 h-3 text-rose-400 fill-current" />
                                                    {project.likeCount || 0}
                                                </span>
                                            </div>
                                            <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                                                <div>
                                                    <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                                                        {project.title}
                                                    </h4>
                                                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                                                        {project.description}
                                                    </p>
                                                </div>

                                                <div className="space-y-2.5">
                                                    {tags.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {tags.slice(0, 3).map((tag) => (
                                                                <span
                                                                    key={tag}
                                                                    className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                                                                >
                                                                    {tag}
                                                                </span>
                                                            ))}
                                                            {tags.length > 3 && (
                                                                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                                                    +{tags.length - 3}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    {(project.githubLink || project.liveDemoLink) && (
                                                        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                                                            {project.githubLink && (
                                                                <a
                                                                    href={project.githubLink}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-500"
                                                                >
                                                                    <GithubIcon className="w-3.5 h-3.5" />
                                                                    Code
                                                                </a>
                                                            )}
                                                            {project.liveDemoLink && (
                                                                <a
                                                                    href={project.liveDemoLink}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                                >
                                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                                    Live Demo
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                    ) : userPosts.length === 0 ? (
                        <p className="text-center text-slate-400 text-sm py-8">
                            No posts or reels yet.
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
                                            <span className="shrink-0 ml-2 inline-flex items-center gap-1 text-rose-500 font-semibold">
                                                <Heart className="w-3.5 h-3.5 fill-current" />
                                                {post.likeCount || 0}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* EDIT PROFILE MODAL */}
            {isEditing && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-5">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                                <Edit3 className="w-5 h-5 text-indigo-500" />
                                Edit Profile
                            </h3>
                            <button
                                type="button"
                                onClick={closeEditModal}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateProfile} className="space-y-4">
                            {/* Avatar Preview + Camera Upload */}
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    <img
                                        src={modalAvatarSrc}
                                        alt="Avatar preview"
                                        className="w-20 h-20 rounded-2xl object-cover border-2 border-slate-200 dark:border-slate-700"
                                    />
                                    <label
                                        htmlFor="profile-avatar-upload"
                                        className="absolute -bottom-2 -right-2 p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow cursor-pointer transition"
                                        title="Change profile photo"
                                    >
                                        <Camera className="w-4 h-4" />
                                    </label>
                                    <input
                                        id="profile-avatar-upload"
                                        type="file"
                                        accept="image/*"
                                        onChange={handleImageChange}
                                        className="hidden"
                                    />
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                    <p className="font-semibold text-slate-700 dark:text-slate-200 text-sm">
                                        Profile Photo
                                    </p>
                                    <p className="mt-0.5">Click the camera icon to upload a new photo.</p>
                                </div>
                            </div>

                            {/* Banner Theme Picker */}
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                                    Cover Banner Theme
                                </label>
                                <div className="grid grid-cols-6 gap-2">
                                    {Object.entries(BANNER_THEMES).map(([key, theme]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setBannerTheme(key)}
                                            title={theme.label}
                                            className={`h-8 rounded-lg bg-gradient-to-r ${theme.gradient} transition flex items-center justify-center ${
                                                bannerTheme === key
                                                    ? "ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-[#111827]"
                                                    : "opacity-80 hover:opacity-100"
                                            }`}
                                        >
                                            {bannerTheme === key && <Check className="w-4 h-4 text-white drop-shadow" />}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                        Headline / Role
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={120}
                                        value={headline}
                                        onChange={(e) => setHeadline(e.target.value)}
                                        placeholder="Full-Stack Developer"
                                        className="input-style py-2 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                        Availability Status
                                    </label>
                                    <select
                                        value={availabilityStatus}
                                        onChange={(e) => setAvailabilityStatus(e.target.value)}
                                        className="input-style py-2 text-sm"
                                    >
                                        <option value="NONE">Hidden</option>
                                        <option value="OPEN_TO_WORK">Open to Work</option>
                                        <option value="BUILDING">Building</option>
                                        <option value="OPEN_TO_COLLAB">Open to Collab</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Mobile
                                </label>
                                <input
                                    type="text"
                                    value={mobile}
                                    onChange={(e) => setMobile(e.target.value)}
                                    placeholder="+91 98765 43210"
                                    className="input-style py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    GitHub URL
                                </label>
                                <input
                                    type="url"
                                    value={githubLink}
                                    onChange={(e) => setGithubLink(e.target.value)}
                                    placeholder="https://github.com/username"
                                    className="input-style py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Portfolio URL
                                </label>
                                <input
                                    type="url"
                                    value={portfolioLink}
                                    onChange={(e) => setPortfolioLink(e.target.value)}
                                    placeholder="https://yourportfolio.dev"
                                    className="input-style py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                    Bio
                                </label>
                                <textarea
                                    rows={3}
                                    value={bio}
                                    onChange={(e) => setBio(e.target.value)}
                                    placeholder="Tell others about what you build..."
                                    className="input-style py-2 text-sm resize-none"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={closeEditModal}
                                    disabled={savingProfile}
                                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingProfile}
                                    className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold transition"
                                >
                                    {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {savingProfile ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* FOLLOWERS / FOLLOWING MODAL */}
            {followModal.open && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                                <Users className="w-5 h-5 text-indigo-500" />
                                {followModal.title}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setFollowModal({ open: false, title: "", users: [] })}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {followModal.users.length === 0 ? (
                            <p className="text-sm text-slate-400 py-6 text-center">No users found.</p>
                        ) : (
                            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                {followModal.users.map((u) => {
                                    const userAvatarUrl = resolveImageUrl(u.profileImage);
                                    return (
                                        <div
                                            key={u.id}
                                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60"
                                        >
                                            <div
                                                onClick={() => {
                                                    setFollowModal({ open: false, title: "", users: [] });
                                                    navigate(`/profile/${u.id}`);
                                                }}
                                                className="flex items-center gap-3 min-w-0 cursor-pointer"
                                            >
                                                {userAvatarUrl ? (
                                                    <img
                                                        src={userAvatarUrl}
                                                        alt={u.name}
                                                        className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                                                    />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0 text-sm">
                                                        {u.name?.charAt(0)?.toUpperCase()}
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate hover:text-indigo-500">
                                                        {u.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                                                        <Zap className="w-3 h-3 text-amber-500" />
                                                        {u.devScore} • {u.badge}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFollowModal({ open: false, title: "", users: [] });
                                                        navigate(`/profile/${u.id}`);
                                                    }}
                                                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition"
                                                >
                                                    View
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFollowModal({ open: false, title: "", users: [] });
                                                        navigate(`/chat/${u.id}`);
                                                    }}
                                                    className="px-3 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-semibold transition"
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
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">
                {label}
            </p>
            <p
                className={`text-xl font-black ${
                    customClass
                        ? customClass
                        : highlight
                        ? "text-indigo-600 dark:text-indigo-400"
                        : "text-slate-900 dark:text-slate-100"
                }`}
            >
                {value}
            </p>
        </div>
    );
}

function ProfileSkeleton() {
    return (
        <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 md:py-8 px-4 sm:px-6">
            <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6 animate-pulse">
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="h-32 sm:h-40 bg-slate-200 dark:bg-slate-800" />
                    <div className="px-5 sm:px-8 pb-6 sm:pb-8">
                        <div className="-mt-12 sm:-mt-16 w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-slate-300 dark:bg-slate-700 border-4 border-white dark:border-[#111827]" />
                        <div className="mt-4 space-y-3">
                            <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                            <div className="h-4 w-72 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                            <div className="h-4 w-56 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                        {[1, 2, 3, 4].map((item) => (
                            <div key={item} className="h-20 bg-slate-100 dark:bg-slate-800/70 rounded-xl" />
                        ))}
                    </div>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-3">
                    <div className="h-5 w-44 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[1, 2].map((item) => (
                            <div key={item} className="h-20 bg-slate-100 dark:bg-slate-800/70 rounded-xl" />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Profile;
