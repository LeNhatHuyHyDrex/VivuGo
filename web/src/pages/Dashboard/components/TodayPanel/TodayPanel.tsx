import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellSlash, Clock, NavigationArrow } from "@phosphor-icons/react";
import type { TripPlan } from "../../types";
import { dateOfDay, hasRealCoords } from "../../../ItineraryDetail/itineraryModel";

const REMINDER_LEAD_MIN = 30;

const todayLocal = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

interface Props {
  trip: TripPlan | null;
}

/**
 * "Hôm nay" for a trip that is under way: today's stops in order, the next one highlighted
 * with a live countdown, and an optional reminder shown 30 minutes before the next stop
 * (browser notification — works while this tab stays open).
 */
const TodayPanel: React.FC<Props> = ({ trip }) => {
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [reminders, setReminders] = useState(() => {
    try {
      return typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem("vivugo:reminders") === "on";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const today = todayLocal();
  const stops = useMemo(() => {
    if (!trip || trip.status !== "ongoing") return [];
    return trip.state.points
      .filter((p) => dateOfDay(trip.state.meta.startDate, p.day || 1) === today)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [trip, today]);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const next = stops.find((p) => minutesOf(p.time) >= nowMinutes);

  // One reminder per stop, fired while the page is open.
  useEffect(() => {
    if (!reminders || !next || typeof Notification === "undefined") return;
    const msUntil = (minutesOf(next.time) - REMINDER_LEAD_MIN - nowMinutes) * 60_000 - now.getSeconds() * 1000;
    if (msUntil < 0 || msUntil > 6 * 3600_000) return;
    const timer = setTimeout(() => {
      new Notification(`Sắp tới: ${next.name}`, { body: `Bắt đầu lúc ${next.time}${next.address ? ` · ${next.address}` : ""}` });
    }, msUntil);
    return () => clearTimeout(timer);
  }, [reminders, next, nowMinutes, now]);

  if (!trip || trip.status !== "ongoing") return null;

  const toggleReminders = async () => {
    if (typeof Notification === "undefined") return;
    if (reminders) {
      setReminders(false);
      try {
        localStorage.setItem("vivugo:reminders", "off");
      } catch {
        /* storage blocked: the toggle still works for this session */
      }
      return;
    }
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission === "granted") {
      setReminders(true);
      try {
        localStorage.setItem("vivugo:reminders", "on");
      } catch {
        /* see above */
      }
    }
  };

  return (
    <section
      style={{
        margin: "0 0 20px",
        padding: 18,
        borderRadius: 22,
        background: "linear-gradient(135deg, rgba(51,215,209,.14), rgba(14,165,233,.1))",
        border: "1px solid rgba(51,215,209,.35)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>Hôm nay · {trip.title}</h3>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-muted, #64748b)" }}>
            {stops.length > 0
              ? next
                ? `Điểm tiếp theo: ${next.name} lúc ${next.time} (còn ${Math.max(minutesOf(next.time) - nowMinutes, 0)} phút)`
                : "Bạn đã đi hết các điểm của hôm nay."
              : "Hôm nay chưa có điểm nào trong lịch trình."}
          </p>
        </div>
        {typeof Notification !== "undefined" && (
          <button
            type="button"
            onClick={toggleReminders}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "none", borderRadius: 12, padding: "8px 14px", fontWeight: 800, cursor: "pointer", background: reminders ? "#10b981" : "#0f172a", color: "#fff" }}
            title="Nhắc 30 phút trước mỗi điểm (hoạt động khi tab này còn mở)"
          >
            {reminders ? <Bell size={16} weight="fill" /> : <BellSlash size={16} weight="bold" />}
            {reminders ? "Đang nhắc trước 30 phút" : "Bật nhắc giờ"}
          </button>
        )}
      </div>

      {stops.length > 0 && (
        <ol style={{ listStyle: "none", margin: "14px 0 0", padding: 0, display: "grid", gap: 8 }}>
          {stops.map((p) => {
            const isNext = next?.id === p.id;
            const done = minutesOf(p.endTime || p.time) < nowMinutes;
            return (
              <li
                key={p.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 14,
                  background: isNext ? "var(--surface)" : "var(--surface-2)",
                  boxShadow: isNext ? "0 6px 18px rgba(14,165,233,.25)" : "none",
                  opacity: done ? 0.55 : 1,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 900, minWidth: 96, color: "#0ea5e9" }}>
                  <Clock size={15} weight="bold" /> {p.time}
                  {p.endTime ? `–${p.endTime}` : ""}
                </span>
                <span style={{ flex: 1, fontWeight: 700, textDecoration: done ? "line-through" : "none" }}>{p.name}</span>
                {hasRealCoords(p) && (
                  <button
                    type="button"
                    onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, "_blank", "noopener")}
                    title="Chỉ đường trên Google Maps"
                    style={{ border: "none", background: "rgba(14,165,233,.12)", color: "#0ea5e9", borderRadius: 10, padding: 7, cursor: "pointer", display: "grid" }}
                  >
                    <NavigationArrow size={16} weight="bold" />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <button
        type="button"
        onClick={() => navigate(`/itinerary-detail/${trip.id}`)}
        style={{ marginTop: 12, border: "none", background: "transparent", color: "#0ea5e9", fontWeight: 800, cursor: "pointer", padding: 0 }}
      >
        Mở toàn bộ lịch trình →
      </button>
    </section>
  );
};

export default TodayPanel;
