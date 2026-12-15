import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { MULTIPLAYER_GAMES_CATALOG } from "./gamesCatalog";

function MultiplayerGameLobby() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const game = MULTIPLAYER_GAMES_CATALOG.find((g) => g.slug === slug);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [sendingId, setSendingId] = useState(null);

  const openFriendInviteModal = async () => {
    setInviteOpen(true);
    setSearch("");
    setLoadingContacts(true);
    try {
      const token = localStorage.getItem("token");
      const email = token ? jwtDecode(token)?.sub : null;
      const meRes = email ? await API.get(`/users/email/${email}`) : null;
      const myId = meRes?.data?.id;

      const [allRes, followingRes, summaryRes] = await Promise.all([
        API.get("/users/all"),
        myId ? API.get(`/users/${myId}/following`) : Promise.resolve({ data: [] }),
        API.get("/chat/summary"),
      ]);

      const followingIds = new Set((followingRes.data || []).map((u) => Number(u.id)));
      const summary = summaryRes.data || {};

      const chatContacts = (allRes.data || []).filter((u) => {
        const uid = Number(u.id);
        if (myId && uid === Number(myId)) return false;
        return followingIds.has(uid) || Boolean(summary[uid] || summary[String(uid)]);
      });

      setContacts(chatContacts);
    } catch {
      setContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  };

  useEffect(() => {
    setInviteOpen(false);
  }, [slug]);

  const handleSendInvite = async (targetUser) => {
    if (!game) return;
    setSendingId(targetUser.id);
    try {
      const res = await API.post("/multiplayer/invite", {
        receiverId: targetUser.id,
        gameSlug: game.slug,
      });
      showToast(`Invite sent to ${targetUser.name} via Chat!`, "success");
      setInviteOpen(false);
      navigate(`/games/multi/${res.data.roomId}`);
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to send invite", "error");
      setSendingId(null);
    }
  };

  if (!game) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center">
        <p className="text-slate-600 dark:text-slate-300 mb-4">Multiplayer game not found.</p>
        <button
          onClick={() => navigate("/games")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Back to Dev Arcade
        </button>
      </div>
    );
  }

  const filteredContacts = contacts.filter((u) =>
    `${u.name || ""} ${u.email || ""}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const modeCards = [
    {
      id: "ai",
      icon: "🤖",
      badge: "Solo Practice",
      title: "Play vs AI",
      description: "Challenge the built-in computer opponent offline at your own pace.",
      cta: "Start vs AI",
      accent: "from-indigo-500 to-blue-500",
      badgeColor: "text-indigo-600 dark:text-indigo-400",
      btnClass: "bg-indigo-600 hover:bg-indigo-500 text-white",
      onClick: () => navigate(`/games/local/${game.slug}?mode=ai`),
    },
    {
      id: "local",
      icon: "👥",
      badge: "Same Device",
      title: "2P Pass & Play",
      description: "Play offline with a friend sitting next to you on this same screen.",
      cta: "Start 2P Local",
      accent: "from-cyan-500 to-teal-500",
      badgeColor: "text-cyan-600 dark:text-cyan-400",
      btnClass: "bg-cyan-600 hover:bg-cyan-500 text-white",
      onClick: () => navigate(`/games/local/${game.slug}?mode=local`),
    },
    {
      id: "friends",
      icon: "⚔️",
      badge: "Online 1v1",
      title: "Play with Friends",
      description: "Send a live game challenge card via Chat to anyone in your Chat list.",
      cta: "Invite Friend",
      accent: "from-emerald-500 to-green-500",
      badgeColor: "text-emerald-600 dark:text-emerald-400",
      btnClass: "bg-emerald-600 hover:bg-emerald-500 text-white",
      onClick: openFriendInviteModal,
    },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${game.gradient} flex items-center justify-center text-2xl shadow-sm shrink-0`}
            >
              {game.icon}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {game.category}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {game.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                {game.description}
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate("/games?tab=multiplayer")}
            className="self-start sm:self-center px-4 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0"
          >
            ← Back to Arcade
          </button>
        </div>

        {/* 3 Equal Mode Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {modeCards.map((card) => (
            <div
              key={card.id}
              onClick={card.onClick}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-indigo-400/70 cursor-pointer transition flex flex-col"
            >
              <div className={`h-2 bg-gradient-to-r ${card.accent}`} />
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.accent} flex items-center justify-center text-2xl shadow-sm shrink-0`}
                  >
                    {card.icon}
                  </div>
                  <div>
                    <span className={`text-[11px] font-bold uppercase tracking-wider ${card.badgeColor}`}>
                      {card.badge}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </h2>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-3 flex-1">
                  {card.description}
                </p>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    card.onClick();
                  }}
                  className={`mt-5 w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition ${card.btnClass}`}
                >
                  {card.cta}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Invite Friend Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {game.icon} Invite Friend to {game.title}
              </h3>
              <button
                onClick={() => setInviteOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-xl"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Select a friend from your Chat list to send an instant game challenge.
            </p>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chat contacts..."
              className="w-full mb-3 px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            {loadingContacts ? (
              <p className="text-sm text-slate-500 py-6 text-center">Loading chat contacts...</p>
            ) : filteredContacts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No contacts in your Chat list yet. Follow a developer or message them first!
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredContacts.map((u) => {
                  const avatar = resolveImageUrl(u.profileImage);
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={u.name}
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                            {u.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            ⚡ {u.devScore} pts
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleSendInvite(u)}
                        disabled={sendingId === u.id}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 disabled:opacity-60 transition"
                      >
                        {sendingId === u.id ? "Sending..." : "Invite"}
                      </button>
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

export default MultiplayerGameLobby;
