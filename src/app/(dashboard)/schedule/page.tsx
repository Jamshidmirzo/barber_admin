"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import api from "@/lib/api";
import { useSalon, isManager } from "@/hooks/useSalon";

// ─── helpers ───────────────────────────────────────────────────────────────

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type DayKey = (typeof DAY_KEYS)[number];
const MONTH_KEYS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"] as const;

function fmtDateISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function parseISO(s: string) { const [y,m,d]=s.split("-").map(Number); return new Date(y,m-1,d); }
function addDays(d: Date, n: number) { const r=new Date(d); r.setDate(r.getDate()+n); return r; }
function fmtMoney(v: number, suffix: string) { return (v/1_000_000).toFixed(1).replace(".",",")+" "+suffix; }

// ─── page entry ─────────────────────────────────────────────────────────────

export default function SchedulePage() {
  const { role } = useSalon();
  // Manager-only page (the layout redirects masters away): the team week
  // grid. Barbers edit their own hours in the Hayrli Pro app.
  if (!isManager(role)) return null;
  return <TeamScheduleGrid />;
}

// ─── types ──────────────────────────────────────────────────────────────────

interface DayStats { booked: number; free: number; blocked: number; revenue: number; }
interface ScheduleSlot {
  slot_id: string;
  starts_at: string; // "HH:MM"
  ends_at: string;   // "HH:MM"
  status: "booked" | "free" | "blocked";
  client_name: string | null;
  service: string | null;
  reason: string | null;
}
interface DaySchedule { working_hours: { start: string; end: string } | null; slots: ScheduleSlot[]; stats: DayStats; }
interface BarberWeek { master_id: string; name: string; avatar_url: string | null; days: Record<string, DaySchedule>; }
interface WeekSchedule { week_start: string; barbers: BarberWeek[]; }

// ─── owner: summary grid ────────────────────────────────────────────────────

interface DetailTarget { barberName: string; dayKey: DayKey; date: Date; slots: ScheduleSlot[]; }

function TeamScheduleGrid() {
  const t = useTranslations("Schedule");
  const { salon } = useSalon();
  const [anchor, setAnchor] = useState(() => fmtDateISO(new Date()));
  const [barberFilter, setBarberFilter] = useState("all");
  const [detail, setDetail] = useState<DetailTarget | null>(null);

  const { data, isLoading } = useQuery<WeekSchedule>({
    queryKey: ["salon-schedule", salon.id, anchor],
    queryFn: () => api.get(`/salons/${salon.id}/schedule/week`, { params: { date: anchor } }).then(r => r.data),
  });

  const weekStart = data ? parseISO(data.week_start) : parseISO(anchor);
  const weekDates = DAY_KEYS.map((_, i) => addDays(weekStart, i));

  const barbers = useMemo(() => {
    if (!data) return [];
    if (barberFilter === "all") return data.barbers;
    return data.barbers.filter(b => b.master_id === barberFilter);
  }, [data, barberFilter]);

  const weekEnd = addDays(weekStart, 6);
  const weekLabel = `${weekStart.getDate()} ${t(`months.${MONTH_KEYS[weekStart.getMonth()]}`)} – ${weekEnd.getDate()} ${t(`months.${MONTH_KEYS[weekEnd.getMonth()]}`)}`;

  // weekly aggregates for KPI cards
  const weeklyStats = useMemo(() => {
    let totalBooked = 0, totalRevenue = 0, totalSlots = 0;
    for (const b of barbers) {
      for (const day of Object.values(b.days)) {
        totalBooked += day.stats.booked;
        totalRevenue += day.stats.revenue;
        totalSlots += day.stats.booked + day.stats.free;
      }
    }
    const avgLoad = totalSlots > 0 ? Math.round((totalBooked / totalSlots) * 100) : 0;
    return { totalBooked, totalRevenue, avgLoad };
  }, [barbers]);

  const card: React.CSSProperties = {
    background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)",
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 600, color: "var(--text)", margin: 0 }}>
          {t("team.title")}
        </h1>
        <p style={{ color: "var(--text2)", fontSize: 13, marginTop: 4, marginBottom: 0 }}>
          {t("team.subtitle")}
        </p>
      </div>

      {/* Week nav + barber filter */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            onClick={() => setAnchor(fmtDateISO(addDays(weekStart, -7)))}
            style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", cursor: "pointer", color: "var(--text2)" }}
          >
            <ChevronLeft size={15} />
          </button>
          <span style={{ color: "var(--text)", fontSize: 13, fontWeight: 600, minWidth: 148, textAlign: "center" }}>{weekLabel}</span>
          <button
            onClick={() => setAnchor(fmtDateISO(addDays(weekStart, 7)))}
            style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", cursor: "pointer", color: "var(--text2)" }}
          >
            <ChevronRight size={15} />
          </button>
          <button
            onClick={() => setAnchor(fmtDateISO(new Date()))}
            style={{ fontSize: 12, color: "var(--gold)", background: "none", border: "none", cursor: "pointer", marginLeft: 4, minHeight: 34, padding: "0 6px" }}
          >
            {t("team.today")}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <FilterChip active={barberFilter === "all"} onClick={() => setBarberFilter("all")}>{t("team.filterAll")}</FilterChip>
          {data?.barbers.map(b => (
            <FilterChip key={b.master_id} active={barberFilter === b.master_id} onClick={() => setBarberFilter(b.master_id)}>
              {b.name}
            </FilterChip>
          ))}
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div style={{ ...card, height: 280, animation: "pulse 1.5s infinite" }}>
          <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
        </div>
      ) : barbers.length === 0 ? (
        <div style={{ ...card, padding: 40, textAlign: "center", color: "var(--text2)", fontSize: 14 }}>
          {t("team.emptyMasters")}
        </div>
      ) : (
        <div className="table-scroll" style={card}>
          <div style={{ minWidth: "fit-content" }}>
          {/* Header row */}
          <div className="sched-grid" style={{ borderBottom: "1px solid var(--border)" }}>
            <div className="sched-name" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em", color: "var(--text3)", fontWeight: 600 }}>
              {t("team.masterColumn")}
            </div>
            {DAY_KEYS.map((key, i) => {
              const d = weekDates[i];
              return (
                <div key={key} style={{ padding: "14px 8px", textAlign: "center", fontSize: 12, fontWeight: 600, color: "var(--text2)", borderLeft: "1px solid rgba(255,255,255,0.05)" }}>
                  {t(`daysShort.${key}`)} <span style={{ color: "var(--text3)", fontWeight: 400 }}>{d.getDate()}</span>
                </div>
              );
            })}
          </div>

          {/* Body rows */}
          {barbers.map((b) => (
            <div key={b.master_id} className="sched-grid" style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
              <div className="sched-name" style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <Avatar name={b.name} url={b.avatar_url} />
                <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "var(--text)" }}>
                  {b.name}
                </span>
              </div>
              {DAY_KEYS.map((key, i) => {
                const day = b.days[key];
                const isWorking = !!day?.working_hours;
                const count = day?.stats.booked ?? 0;
                const clickable = isWorking && count > 0;
                let cellBg = "transparent";
                let cellBorder = "1px dashed var(--text3)";
                let cellColor = "var(--text3)";
                let cellLabel = "—";
                if (isWorking) {
                  if (count > 0) {
                    cellBg = "var(--gold-dim)";
                    cellBorder = "1px solid color-mix(in srgb, var(--gold) 32%, transparent)";
                    cellColor = "var(--gold)";
                    cellLabel = t("team.cellBooked", { count });
                  } else {
                    cellBg = "transparent";
                    cellBorder = "1px solid var(--border)";
                    cellColor = "var(--text3)";
                    cellLabel = "—";
                  }
                }
                return (
                  <div key={key} style={{ borderLeft: "1px solid rgba(255,255,255,0.05)", padding: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => clickable && setDetail({ barberName: b.name, dayKey: key, date: weekDates[i], slots: day.slots })}
                      style={{
                        width: "100%", height: 42, borderRadius: 8, background: cellBg, border: cellBorder,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 12, fontWeight: 600, color: cellColor, fontFamily: "inherit",
                        cursor: clickable ? "pointer" : "default",
                      }}
                    >
                      {cellLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid-3" style={{ gap: 16, marginTop: 16 }}>
        <KpiCard label={t("team.kpiBookings")} value={String(weeklyStats.totalBooked)} />
        <KpiCard label={t("team.kpiRevenue")} value={weeklyStats.totalRevenue > 0 ? fmtMoney(weeklyStats.totalRevenue, t("team.million")) : "—"} gold />
        <KpiCard label={t("team.kpiAvgLoad")} value={`${weeklyStats.avgLoad}%`} />
      </div>

      {/* Legend */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", marginTop: 16, fontSize: 12, color: "var(--text2)" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 14, height: 14, borderRadius: 4, background: "var(--gold-dim)", border: "1px solid color-mix(in srgb, var(--gold) 32%, transparent)", display: "inline-block" }} />
          {t("team.legendBooked")}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 14, height: 14, borderRadius: 4, background: "transparent", border: "1px solid var(--border)", display: "inline-block" }} />
          {t("team.legendFree")}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 14, height: 14, borderRadius: 4, background: "transparent", border: "1px dashed var(--text3)", display: "inline-block" }} />
          {t("team.legendDayOff")}
        </span>
      </div>

      {detail && <DetailModal target={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

// ─── owner: read-only appointment detail popover ───────────────────────────

function DetailModal({ target, onClose }: { target: DetailTarget; onClose: () => void }) {
  const t = useTranslations("Schedule");
  const booked = target.slots.filter(s => s.status === "booked");
  return (
    <div
      onClick={onClose}
      className="modal-overlay"
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70 }}
    >
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 420, background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: 22 }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 600, color: "var(--text)" }}>
              {target.barberName}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text2)", marginTop: 2 }}>
              {t(`days.${target.dayKey}`)}, {target.date.getDate()} {t(`months.${MONTH_KEYS[target.date.getMonth()]}`)}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "var(--text2)", fontSize: 13, cursor: "pointer", padding: "0 4px", minHeight: 44, marginTop: -10 }}
          >
            {t("team.detail.close")}
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
          {booked.length === 0 ? (
            <div style={{ color: "var(--text3)", fontSize: 13, textAlign: "center", padding: "16px 0" }}>
              {t("team.detail.empty")}
            </div>
          ) : (
            booked.map((s) => (
              <div key={s.slot_id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 12px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10 }}>
                <div style={{ fontFamily: "var(--font-display)", fontWeight: 600, fontSize: 13.5, color: "var(--text)", width: 92, flex: "none" }}>
                  {s.starts_at}–{s.ends_at}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {s.client_name ?? t("team.detail.unknownClient")}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 1, overflowWrap: "anywhere" }}>
                    {s.service ?? t("team.detail.unknownService")}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ─── small components ───────────────────────────────────────────────────────

function Avatar({ name, url }: { name: string; url: string | null }) {
  const initials = name.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 8, background: "var(--gold-dim)", border: "1px solid color-mix(in srgb, var(--gold) 32%, transparent)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "var(--gold)", overflow: "hidden" }}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : (initials || "?")}
    </span>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{ padding: "5px 12px", borderRadius: "var(--radius)", border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600, background: active ? "var(--gold)" : "var(--card)", color: active ? "var(--on-gold)" : "var(--text2)", transition: "background 0.15s, color 0.15s" }}
    >
      {children}
    </button>
  );
}

function KpiCard({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 15, padding: "var(--card-pad)", minWidth: 0 }}>
      <div style={{ fontSize: 12, color: "var(--text2)", marginBottom: 10 }}>{label}</div>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 600, color: gold ? "var(--gold)" : "var(--text)", overflowWrap: "anywhere" }}>
        {value}
      </div>
    </div>
  );
}
