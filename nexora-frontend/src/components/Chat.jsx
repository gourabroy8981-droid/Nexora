import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API from "../services/api";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";

function ChatPage() {
  const [senderId, setSenderId] = useState(() => {
    const stored = sessionStorage.getItem("userId") || localStorage.getItem("userId");
    return stored ? Number(stored) : null;
  });
  const { userId } = useParams();

  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [stompClient, setStompClient] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [chatSummary, setChatSummary] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);

  const messagesEndRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const typingTimeoutsRef = useRef({});
  const commonEmojis = ["😀", "😂", "😍", "👍", "🙏", "🔥", "🎉", "❤️", "🙌", "✨", "🚀", "💯"];

  useEffect(() => {
    if (senderId) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      const decoded = jwtDecode(token);
      if (decoded?.sub) {
        API.get(`/users/email/${decoded.sub}`)
          .then((res) => {
            if (res.data?.id) {
              localStorage.setItem("userId", res.data.id);
              sessionStorage.setItem("userId", res.data.id);
              setSenderId(Number(res.data.id));
            }
          })
          .catch(console.error);
      }
    } catch (e) {
      console.error(e);
    }
  }, [senderId]);

  const loadSummary = () => {
    if (!senderId) return;
    API.get("/chat/summary")
      .then((res) => setChatSummary(res.data || {}))
      .catch(console.error);
  };

  useEffect(() => {
    API.get("/users/all")
        .then(res => setUsers(res.data))
        .catch(console.error);
  }, []);

  useEffect(() => {
    loadSummary();
  }, [senderId]);

  useEffect(() => {
    if (userId && users.length > 0) {
      const user = users.find(u => u.id === Number(userId));
      if (user) setSelectedUser(user);
    }
  }, [userId, users]);

  useEffect(() => {
    if (!senderId) return;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${senderId}`),
      reconnectDelay: 3000,
      onConnect: () => {
        client.subscribe(`/topic/private/${senderId}`, (msg) => {
          const data = JSON.parse(msg.body);

          if (data.seen === true && data.content === null) {
            setMessages(prev =>
                prev.map(m =>
                    Number(m.senderId) === Number(data.senderId) &&
                    Number(m.receiverId) === Number(data.receiverId)
                        ? { ...m, seen: true }
                        : m
                )
            );
            return;
          }

          setMessages(prev => {
            if (prev.some(m => m.id === data.id)) return prev;
            return [...prev, data];
          });

          const peerId = Number(data.senderId) === Number(senderId)
            ? Number(data.receiverId)
            : Number(data.senderId);

          setChatSummary(prev => {
            const existing = prev[peerId] || { unreadCount: 0 };
            const isIncomingUnread = Number(data.senderId) !== Number(senderId);
            return {
              ...prev,
              [peerId]: {
                ...existing,
                lastMessage: data.content,
                unreadCount: isIncomingUnread ? (existing.unreadCount || 0) + 1 : existing.unreadCount || 0,
              }
            };
          });

          if (Number(data.senderId) !== Number(senderId)) {
            setTypingUsers(prev => ({ ...prev, [Number(data.senderId)]: false }));
          }
        });

        client.subscribe("/topic/online-users", (msg) => {
          const ids = JSON.parse(msg.body).map(Number);
          setOnlineUsers(ids);
        });

        client.subscribe(`/topic/typing/${senderId}`, (msg) => {
          const data = JSON.parse(msg.body);
          const fromId = Number(data.senderId);
          setTypingUsers(prev => ({ ...prev, [fromId]: Boolean(data.typing) }));

          if (typingTimeoutsRef.current[fromId]) {
            clearTimeout(typingTimeoutsRef.current[fromId]);
          }
          if (data.typing) {
            typingTimeoutsRef.current[fromId] = setTimeout(() => {
              setTypingUsers(prev => ({ ...prev, [fromId]: false }));
            }, 2500);
          }
        });
      }
    });

    client.activate();
    setStompClient(client);

    return () => client.deactivate();
  }, [senderId]);

  useEffect(() => {
    if (!selectedUser || !senderId) return;

    API.get(`/chat/messages/${senderId}/${selectedUser.id}`)
        .then(res => {
          const normalized = res.data.map(msg => ({
            ...msg,
            senderId: Number(msg.senderId),
            receiverId: Number(msg.receiverId)
          }));
          setMessages(normalized);
        })
        .catch(console.error);

  }, [selectedUser, senderId]);

  const sendMessage = () => {
    if (!text.trim() || !selectedUser || !stompClient?.active) return;

    const msg = {
      senderId,
      receiverId: selectedUser.id,
      content: text,
      seen: false
    };

    stompClient.publish({
      destination: "/app/private-message",
      body: JSON.stringify(msg)
    });

    stompClient.publish({
      destination: "/app/typing",
      body: JSON.stringify({
        senderId,
        receiverId: selectedUser.id,
        typing: false
      })
    });

    setText("");
    setShowEmojiPicker(false);
  };

  const handleTypingChange = (val) => {
    setText(val);
    if (!selectedUser || !stompClient?.active) return;

    const now = Date.now();
    if (val.trim() && now - lastTypingSentRef.current > 1200) {
      lastTypingSentRef.current = now;
      stompClient.publish({
        destination: "/app/typing",
        body: JSON.stringify({
          senderId,
          receiverId: selectedUser.id,
          typing: true
        })
      });
    }
  };

  const addEmoji = (emoji) => {
    setText(prev => prev + emoji);
  };

  useEffect(() => {
    if (!selectedUser || !stompClient?.active) return;

    const hasUnseen = messages.some(m =>
        Number(m.senderId) === Number(selectedUser.id) &&
        Number(m.receiverId) === Number(senderId) &&
        !m.seen
    );

    if (!hasUnseen) return;

    stompClient.publish({
      destination: "/app/seen",
      body: JSON.stringify({
        senderId: selectedUser.id,
        receiverId: senderId
      })
    });

    setChatSummary(prev => ({
      ...prev,
      [Number(selectedUser.id)]: {
        ...(prev[Number(selectedUser.id)] || {}),
        unreadCount: 0
      }
    }));

  }, [messages, selectedUser, senderId, stompClient]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const currentUser = users.find(u => Number(u.id) === Number(senderId));

  const filteredUsers = users
    .filter(u => Number(u.id) !== Number(senderId))
    .filter(u =>
      `${u.name || ""} ${u.email || ""}`
        .toLowerCase()
        .includes(searchTerm.trim().toLowerCase())
    );

  const filteredMessages = messages.filter(msg => {
    if (!selectedUser) return false;

    return (
        (Number(msg.senderId) === Number(senderId) &&
            Number(msg.receiverId) === Number(selectedUser.id)) ||
        (Number(msg.senderId) === Number(selectedUser.id) &&
            Number(msg.receiverId) === Number(senderId))
    );
  });

  const renderTicks = (msg) => {
    if (Number(msg.senderId) !== Number(senderId)) return null;
    if (msg.seen) return "✓✓";
    const isReceiverOnline = onlineUsers.includes(msg.receiverId);
    return isReceiverOnline ? "✓✓" : "✓";
  };

  return (
      <div className="flex h-[calc(100dvh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] font-sans transition-colors duration-200 overflow-hidden">

        {/* SIDEBAR */}
        <div className={`${showSidebar ? "flex" : "hidden"} md:flex w-full md:w-[32%] lg:w-[28%] min-w-0 md:min-w-[270px] border-r border-slate-200 dark:border-slate-800 flex-col bg-white dark:bg-[#0F1624]`}>

          {/* Header */}
          <div className="h-[60px] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center px-4 border-b dark:border-gray-700">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">
              {currentUser?.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <h2 className="ml-4 font-bold text-gray-800 dark:text-white">
              {currentUser?.name ? `${currentUser.name} • Chats` : "Chats"}
            </h2>
          </div>

          {/* Search */}
          <div className="p-3">
            <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search contacts..."
                className="w-full bg-[#f0f2f5] dark:bg-[#202c33] text-gray-800 dark:text-white text-sm py-2 px-4 rounded-xl focus:outline-none"
            />
          </div>

          {/* Users */}
          <div className="flex-1 overflow-y-auto">
            {filteredUsers.map(user => {
                const summary = chatSummary[user.id] || chatSummary[String(user.id)];
                const unreadCount = summary?.unreadCount || 0;
                const isTyping = typingUsers[Number(user.id)];

                return (
                <div
                    key={user.id}
                    onClick={() => {
                      setSelectedUser(user);
                      setShowSidebar(false);
                      setChatSummary(prev => ({
                        ...prev,
                        [user.id]: { ...(prev[user.id] || {}), unreadCount: 0 }
                      }));
                    }}
                    className={`flex items-center justify-between px-4 py-3 cursor-pointer ${
                        selectedUser?.id === user.id
                            ? "bg-[#f0f2f5] dark:bg-[#2a3942]"
                            : "hover:bg-gray-50 dark:hover:bg-[#202c33]"
                    }`}
                >
                  <div className="flex items-center min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-full bg-blue-200 text-gray-800 flex items-center justify-center font-bold">
                        {user.name.charAt(0)}
                      </div>
                      {onlineUsers.includes(Number(user.id)) && (
                          <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white dark:border-[#111b21]"></div>
                      )}
                    </div>

                    <div className="ml-4 min-w-0">
                      <h4 className="font-semibold text-gray-800 dark:text-white truncate">{user.name}</h4>
                      <p className={`text-xs truncate ${isTyping ? "text-green-500 font-medium" : "text-gray-500 dark:text-gray-400"}`}>
                        {isTyping
                          ? "typing..."
                          : summary?.lastMessage
                            ? summary.lastMessage
                            : onlineUsers.includes(Number(user.id))
                              ? "online"
                              : ""}
                      </p>
                    </div>
                  </div>

                  {unreadCount > 0 && selectedUser?.id !== user.id && (
                    <span className="ml-2 bg-green-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shrink-0">
                      {unreadCount}
                    </span>
                  )}
                </div>
                );
            })}
          </div>
        </div>

        {/* CHAT AREA */}
        <div className={`flex-1 flex flex-col ${showSidebar ? "hidden md:flex" : "flex"}`}>

          {selectedUser ? (
              <>
                {/* Header */}
                <div className="h-[60px] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center px-4">

                  {/* BACK BUTTON (mobile only) */}
                  <button
                      onClick={() => setShowSidebar(true)}
                      className="md:hidden mr-3 text-xl"
                  >
                    ←
                  </button>

                  <div className="w-10 h-10 rounded-full bg-blue-200 text-gray-800 font-bold flex items-center justify-center mr-3">
                    {selectedUser.name.charAt(0)}
                  </div>

                  <div>
                    <h3 className="font-semibold text-gray-800 dark:text-white">{selectedUser.name}</h3>
                    {typingUsers[Number(selectedUser.id)] ? (
                      <p className="text-xs text-green-500 font-medium">typing...</p>
                    ) : onlineUsers.includes(Number(selectedUser.id)) && (
                      <p className="text-xs text-green-500">online</p>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 flex flex-col space-y-2">

                  {filteredMessages.map((msg, i) => {
                    const isMine = Number(msg.senderId) === Number(senderId);

                    return (
                        <div
                            key={msg.id || i}
                            className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                              className={`px-3.5 py-2 max-w-[85%] sm:max-w-[70%] text-sm rounded-2xl shadow-sm ${
                                  isMine
                                      ? "bg-indigo-600 text-white rounded-br-sm"
                                      : "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm"
                              }`}
                          >
                            {msg.content}

                            {isMine && (
                                <div className={`text-[11px] text-right mt-1 ${msg.seen ? "text-cyan-200" : "text-indigo-200"}`}>
                                  {renderTicks(msg)}
                                </div>
                            )}
                          </div>
                        </div>
                    );
                  })}

                  <div ref={messagesEndRef}></div>
                </div>

                {/* Emoji Picker */}
                {showEmojiPicker && (
                    <div className="p-3 flex flex-wrap gap-2 bg-white dark:bg-[#202c33]">
                      {commonEmojis.map(e => (
                          <button key={e} onClick={() => addEmoji(e)}>
                            {e}
                          </button>
                      ))}
                    </div>
                )}

                {/* Input */}
                <div className="p-2 sm:p-3 flex gap-2 items-center bg-[#f0f2f5] dark:bg-[#202c33]">

                  <button onClick={() => setShowEmojiPicker(!showEmojiPicker)}>
                    😊
                  </button>

                  <input
                      value={text}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                      className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#2a3942] text-gray-800 dark:text-white focus:outline-none"
                      placeholder="Type a message"
                  />

                  <button
                      onClick={sendMessage}
                      disabled={!text.trim()}
                      className="bg-green-500 text-white px-3 py-2 rounded-lg"
                  >
                    Send
                  </button>

                </div>
              </>
          ) : (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                Select a contact to chat
              </div>
          )}

        </div>
      </div>
  );
}

export default ChatPage;