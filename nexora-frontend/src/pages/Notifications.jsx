import { useEffect, useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";

function Notifications() {

  const [notifications, setNotifications] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await API.get("/notifications");
      setNotifications(response.data);
    } catch (error) {
      console.log(error);
      navigate("/");
    }
  };

  const inferRoute = (message = "") => {
    const m = message.toLowerCase();
    if (m.includes("party")) return "/games?tab=party";
    if (m.includes("invited you to play") || m.includes("challenged you")) return "/chat";
    if (m.includes("post")) return "/posts";
    if (m.includes("project")) return "/projects";
    if (m.includes("followed")) return "/suggested";
    if (m.includes("message")) return "/chat";
    return "/dashboard";
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      try {
        await API.put(`/notifications/${notification.id}/read`);
        window.dispatchEvent(new Event("notificationsUpdated"));
      } catch {
        // ignore
      }
    }
    const target = notification.targetUrl || inferRoute(notification.message);
    navigate(target);
  };

  const markAsRead = async (e, id) => {
    e.stopPropagation();
    try {
      await API.put(`/notifications/${id}/read`);
      await fetchNotifications();
      window.dispatchEvent(new Event("notificationsUpdated"));
    } catch (error) {
      console.log(error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await API.put("/notifications/read-all");
      await fetchNotifications();
      window.dispatchEvent(new Event("notificationsUpdated"));
    } catch (error) {
      console.log(error);
    }
  };

  const hasUnread = notifications.some((n) => !n.read);

  return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors">

        <div className="max-w-4xl mx-auto">

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
              🔔 Notifications
            </h2>

            {hasUnread && (
              <button
                onClick={markAllAsRead}
                className="text-xs sm:text-sm bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg w-fit transition"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
              <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                No notifications yet.
              </p>
          ) : (
              <div className="space-y-3 sm:space-y-4">

                {notifications.map((notification) => (

                    <div
                        key={notification.id}
                        onClick={() => handleNotificationClick(notification)}
                        className={`p-3 sm:p-4 md:p-5 rounded-xl shadow-md transition cursor-pointer hover:border-indigo-400
                ${notification.read ? "bg-white dark:bg-[#111827] border border-transparent" : "bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800"}`}
                    >
                      <p className="text-sm sm:text-base text-slate-800 dark:text-gray-100">
                        {notification.message}
                      </p>

                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mt-3">

                <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {new Date(notification.createdAt).toLocaleString()} • <span className="text-indigo-500 font-medium">Open →</span>
                </span>

                        {!notification.read && (
                            <button
                                onClick={(e) => markAsRead(e, notification.id)}
                                className="text-xs sm:text-sm bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700 w-fit"
                            >
                              Mark as read
                            </button>
                        )}

                      </div>

                    </div>

                ))}

              </div>
          )}

        </div>

      </div>
  );
}

export default Notifications;