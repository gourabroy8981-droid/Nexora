import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { PARTY_GAMES_CATALOG } from "./gamesCatalog";

function PartyGameLobby() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const game = PARTY_GAMES_CATALOG.find((g) => g.slug === slug);
  const [playerCount, setPlayerCount] = useState(game?.maxPlayers || 4);
  const [teamMode, setTeamMode] = useState(slug === "carrom" ? "team" : "ffa"); // "ffa" | "team" (for 4P)
  const [carromRule, setCarromRule] = useState("freestyle"); // "freestyle" | "bw"

  const [inviteOpen, setInviteOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [creating, setCreating] = useState(false);

  if (!game) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center">
        <p className="text-slate-600 dark:text-slate-300 mb-4">Party game not found.</p>
        <button
          onClick={() => navigate("/games?tab=party")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Back to Party Arcade
        </button>
      </div>
    );
  }

  const playerOptions = Array.from(
    { length: game.maxPlayers - game.minPlayers + 1 },
    (_, i) => game.minPlayers + i
  );

  const openFriendModal = async () => {
    setInviteOpen(true);
    setSelectedIds([]);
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

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= playerCount - 1) {
        showToast(`You can invite up to ${playerCount - 1} friends for a ${playerCount}P room.`, "info");
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleCreateParty = async () => {
    if (selectedIds.length === 0) {
      showToast("Select at least 1 friend to invite!", "error");
      return;
    }
    setCreating(true);
    try {
      const res = await API.post("/party/invite", {
        gameSlug: game.slug,
        maxPlayers: playerCount,
        receiverIds: selectedIds,
      });
      showToast(`Party invites sent to ${selectedIds.length} friend(s) via Chat!`, "success");
      setInviteOpen(false);
      navigate(`/games/party/${res.data.roomId}`);
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to create party room", "error");
      setCreating(false);
    }
  };

  const filteredContacts = contacts.filter((u) =>
    `${u.name || ""} ${u.email || ""}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const modeCards = [
    {
      id: "ai",
      icon: "🤖",
      badge: `1 Human + ${playerCount - 1} AI Bots`,
      title: "Play vs AI Bots",
      description: `Play a full ${playerCount}-player match solo against smart computer bots.`,
      cta: `Start ${playerCount}P vs Bots`,
      accent: "from-indigo-500 to-blue-500",
      badgeColor: "text-indigo-600 dark:text-indigo-400",
      btnClass: "bg-indigo-600 hover:bg-indigo-500 text-white",
      onClick: () =>
        navigate(
          `/games/party-local/${game.slug}?mode=ai&players=${playerCount}&team=${
            playerCount === 4 && (slug === "carrom" || slug === "ludo") ? teamMode : "ffa"
          }${slug === "carrom" ? `&rule=${carromRule}` : ""}`
        ),
    },
    {
      id: "local",
      icon: "👥",
      badge: `${playerCount}P Same Device`,
      title: "Pass & Play (Offline)",
      description: `${playerCount} friends take turns right here on this same screen.`,
      cta: `Start ${playerCount}P Offline`,
      accent: "from-cyan-500 to-teal-500",
      badgeColor: "text-cyan-600 dark:text-cyan-400",
      btnClass: "bg-cyan-600 hover:bg-cyan-500 text-white",
      onClick: () =>
        navigate(
          `/games/party-local/${game.slug}?mode=local&players=${playerCount}&team=${
            playerCount === 4 && (slug === "carrom" || slug === "ludo") ? teamMode : "ffa"
          }${slug === "carrom" ? `&rule=${carromRule}` : ""}`
        ),
    },
    {
      id: "friends",
      icon: "🎉",
      badge: `Online Group (Up to ${playerCount}P)`,
      title: "Play with Friends",
      description: "Invite multiple friends from your Chat list to one shared live party room.",
      cta: "Invite Friends",
      accent: "from-amber-500 to-rose-500",
      badgeColor: "text-amber-600 dark:text-amber-400",
      btnClass: "bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold",
      onClick: openFriendModal,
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
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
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
            onClick={() => navigate("/games?tab=party")}
            className="self-start sm:self-center px-4 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0"
          >
            ← Back to Arcade
          </button>
        </div>

        {/* Player Count & Team Format Selector */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
              Select Players:
            </span>
            <div className="flex flex-wrap gap-2">
              {playerOptions.map((n) => (
                <button
                  key={n}
                  onClick={() => setPlayerCount(n)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                    playerCount === n
                      ? "bg-amber-500 text-slate-950 shadow-sm"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {n} Players
                </button>
              ))}
            </div>
          </div>

          {slug === "carrom" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Carrom Rules:
              </span>
              <button
                onClick={() => setCarromRule("freestyle")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  carromRule === "freestyle"
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                Freestyle
              </button>
              <button
                onClick={() => setCarromRule("bw")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  carromRule === "bw"
                    ? "bg-slate-900 text-white border border-slate-600"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                ⚪⚫ Black & White
              </button>
            </div>
          )}

          {playerCount === 4 && (slug === "carrom" || slug === "ludo") && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Match Format:
              </span>
              <button
                onClick={() => setTeamMode("ffa")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  teamMode === "ffa"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                Free-for-All (Solo)
              </button>
              <button
                onClick={() => setTeamMode("team")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  teamMode === "team"
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                🤝 2v2 Team Up
              </button>
            </div>
          )}
        </div>

        {/* 3 Mode Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {modeCards.map((card) => (
            <div
              key={card.id}
              onClick={card.onClick}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-amber-400/70 cursor-pointer transition flex flex-col"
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

      {/* Multi-Select Friends Invite Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {game.icon} Invite Friends ({selectedIds.length}/{playerCount - 1})
              </h3>
              <button
                onClick={() => setInviteOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-xl"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Select up to {playerCount - 1} friends from your Chat list to join your {playerCount}P {game.title} room.
            </p>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chat contacts..."
              className="w-full mb-3 px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
            />

            {loadingContacts ? (
              <p className="text-sm text-slate-500 py-6 text-center">Loading chat contacts...</p>
            ) : filteredContacts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No contacts in your Chat list yet. Follow a developer or message them first!
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto mb-4">
                {filteredContacts.map((u) => {
                  const avatar = resolveImageUrl(u.profileImage);
                  const checked = selectedIds.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => toggleSelect(u.id)}
                      className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition ${
                        checked
                          ? "bg-amber-50 dark:bg-amber-500/15 border-amber-400"
                          : "bg-slate-50 dark:bg-slate-800/70 border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {avatar ? (
                          <img src={avatar} alt={u.name} className="w-9 h-9 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                            {u.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {u.name}
                        </p>
                      </div>
                      <input type="checkbox" checked={checked} readOnly className="w-4 h-4 accent-amber-500" />
                    </div>
                  );
                })}
              </div>
            )}

            <button
              onClick={handleCreateParty}
              disabled={creating || selectedIds.length === 0}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition"
            >
              {creating ? "Creating Room..." : `Send ${selectedIds.length} Invite(s) & Open Room`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PartyGameLobby;
