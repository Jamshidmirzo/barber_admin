"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { TrendingUp } from "lucide-react";
import api from "@/lib/api";
import { useSalon } from "@/hooks/useSalon";
import { useIntlLocale } from "@/lib/locale";
import { useAdminCountry, currencyForCountry } from "@/hooks/useAdminCountry";

type Period = "month" | "quarter" | "year";

interface WeeklyStats {
  week_start: string;
  week_end: string;
  appointments_total: number;
  appointments_completed: number;
  revenue_total_uzs: number;
  new_clients: number;
  returning_clients: number;
  top_services: { service_name: string; count: number; revenue: number }[];
  appointments_by_day: { date: string; count: number }[];
  compared_to_previous_week: { appointments_delta_pct: number | null; revenue_delta_pct: number | null };
}

function fmt(n: number | null | undefined, currency: string, locale: string) {
  // `.toLocaleString()` blows up on null — cheap guard here beats
  // scattering `?? 0` at every call site.
  const v = n ?? 0;
  if (v >= 1_000_000) return (v / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 }) + "M " + currency;
  return v.toLocaleString(locale) + " " + currency;
}

const PERIODS: { key: Period }[] = [
  { key:"month"   },
  { key:"quarter" },
  { key:"year"    },
];

const card: React.CSSProperties = {
  background:"var(--card)", border:"1px solid var(--border)", borderRadius:16, padding:"var(--card-pad)",
};

export default function FinancePage() {
  const t = useTranslations("Finance");
  const tCommon = useTranslations("Common");
  const { salon } = useSalon();
  const locale = useIntlLocale();
  const currency = currencyForCountry(useAdminCountry());
  const [period, setPeriod] = useState<Period>("month");

  const { data: stats, isLoading } = useQuery<WeeklyStats>({
    queryKey: ["finance", "stats", salon.id, period],
    queryFn: () => api.get("/masters/me/weekly-stats", { params: { period } }).then((r) => r.data),
  });

  const maxCount = useMemo(
    () => Math.max(...(stats?.appointments_by_day?.map((d) => d.count) ?? [1]), 1),
    [stats],
  );

  const maxRevSvc = useMemo(
    () => Math.max(...(stats?.top_services?.map((s) => s.revenue) ?? [1]), 1),
    [stats],
  );

  // Backend recently rescoped weekly-stats to salon-level; on older
  // responses `compared_to_previous_week` can be missing entirely, so
  // chain through it defensively — this is where the audit's null-crash
  // originated (see AUDIT §Починить/финансы).
  const revDelta = stats?.compared_to_previous_week?.revenue_delta_pct ?? null;

  return (
    <div className="page">
      <div className="page-head" style={{ alignItems:"center", marginBottom:28 }}>
        <div>
          <h1 style={{ fontFamily:"var(--font-display)", fontSize:24, fontWeight:600, color:"var(--text)", margin:0 }}>
            {t("title")}
          </h1>
          <p style={{ color:"var(--text2)", fontSize:13, marginTop:4 }}>{t("subtitle")}</p>
        </div>
        <div style={{ display:"flex", background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius)", padding:4, gap:4 }}>
          {PERIODS.map((p) => (
            <button key={p.key} onClick={() => setPeriod(p.key)} style={{
              padding:"6px 14px", borderRadius:9, border:"none", cursor:"pointer",
              background: period === p.key ? "var(--gold)" : "transparent",
              color: period === p.key ? "var(--on-gold)" : "var(--text2)",
              fontSize:12, fontWeight:600, transition:"background 0.15s, color 0.15s",
            }}>{t(`periods.${p.key}`)}</button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid-4" style={{ gap:16, marginBottom:16 }}>
          {[1,2,3,4].map((i) => <div key={i} style={{ ...card, height:100, animation:"pulse 1.5s infinite" }} />)}
          <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
        </div>
      ) : stats ? (
        <>
          {/* 4 KPI cards */}
          <div className="grid-4" style={{ gap:16, marginBottom:16 }}>
            {/* Revenue — gold gradient */}
            <div style={{
              background:"linear-gradient(150deg,color-mix(in srgb, var(--gold) 12%, transparent),transparent 60%),var(--card)",
              border:"1px solid color-mix(in srgb, var(--gold) 20%, transparent)", borderRadius:16, minWidth:0,
            }} className="kpi-card">
              <div style={{ fontSize:12, color:"var(--text2)", marginBottom:12 }}>{t("kpi.revenue.label")}</div>
              <div className="kpi-value" style={{ fontFamily:"var(--font-display)", fontWeight:600, color:"var(--gold)" }}>
                {fmt(stats.revenue_total_uzs, currency, locale)}
              </div>
              <div style={{ fontSize:12, color: revDelta != null && revDelta >= 0 ? "var(--green)" : "var(--red)", fontWeight:600, marginTop:8 }}>
                {revDelta != null ? `${revDelta >= 0 ? "+" : ""}${revDelta.toFixed(0)}%` : "—"}{" "}
                <span style={{ color:"var(--text3)", fontWeight:400 }}>{t("kpi.revenue.vsPrevious")}</span>
              </div>
            </div>

            <div style={card}>
              <div style={{ fontSize:12, color:"var(--text2)", marginBottom:12 }}>{t("kpi.appointments.label")}</div>
              <div className="kpi-value" style={{ fontFamily:"var(--font-display)", fontWeight:600 }}>
                {stats.appointments_total}
              </div>
              <div style={{ fontSize:12, color:"var(--text3)", marginTop:8 }}>
                {t("kpi.appointments.completed", { count: stats.appointments_completed })}
              </div>
            </div>

            <div style={card}>
              <div style={{ fontSize:12, color:"var(--text2)", marginBottom:12 }}>{t("kpi.newClients.label")}</div>
              <div className="kpi-value" style={{ fontFamily:"var(--font-display)", fontWeight:600 }}>
                {stats.new_clients}
              </div>
              <div style={{ fontSize:12, color:"var(--text3)", marginTop:8 }}>{t("kpi.newClients.caption")}</div>
            </div>

            <div style={card}>
              <div style={{ fontSize:12, color:"var(--text2)", marginBottom:12 }}>{t("kpi.returning.label")}</div>
              <div className="kpi-value" style={{ fontFamily:"var(--font-display)", fontWeight:600 }}>
                {stats.returning_clients}
              </div>
              <div style={{ fontSize:12, color:"var(--text3)", marginTop:8 }}>{t("kpi.returning.caption")}</div>
            </div>
          </div>

          {/* Chart + Top services side by side */}
          <div className="grid-split" style={{ gap:16 }}>
            {/* Bar chart */}
            <div style={card}>
              <div style={{ fontFamily:"var(--font-display)", fontSize:17, fontWeight:600, marginBottom:18 }}>
                {t("charts.byDay.title")}
              </div>
              {stats.appointments_by_day.length > 0 ? (
                <div className="table-scroll">
                <div style={{ display:"flex", alignItems:"flex-end", gap:6, height:170, minWidth: stats.appointments_by_day.length * 24 }}>
                  {stats.appointments_by_day.map((d) => {
                    const pct = d.count / maxCount;
                    const isMax = d.count === maxCount;
                    return (
                      <div key={d.date} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:6, height:"100%", justifyContent:"flex-end" }}>
                        <div style={{
                          width:"100%", borderRadius:"4px 4px 1px 1px",
                          background: isMax ? "var(--gold)" : "color-mix(in srgb, var(--gold) 35%, transparent)",
                          height: `${Math.max(pct * 136, d.count > 0 ? 8 : 2)}px`,
                        }} />
                        <div style={{ fontSize:9.5, color:"var(--text3)" }}>
                          {new Date(d.date).toLocaleDateString(locale, { weekday:"short" })}
                        </div>
                      </div>
                    );
                  })}
                </div>
                </div>
              ) : (
                <div style={{ height:170, display:"flex", alignItems:"center", justifyContent:"center", color:"var(--text3)", fontSize:13 }}>
                  {tCommon("noData")}
                </div>
              )}
            </div>

            {/* Top services */}
            <div style={card}>
              <div style={{ fontFamily:"var(--font-display)", fontSize:17, fontWeight:600, marginBottom:16 }}>
                {t("charts.topServices.title")}
              </div>
              {stats.top_services.length > 0 ? (
                <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
                  {stats.top_services.slice(0, 5).map((s) => (
                    <div key={s.service_name}>
                      <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:6 }}>
                        <span style={{ fontSize:13, fontWeight:600, color:"var(--text)", minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{s.service_name}</span>
                        <span style={{ fontFamily:"var(--font-display)", fontSize:12.5, color:"var(--gold)", fontWeight:600 }}>
                          {fmt(s.revenue, currency, locale)}
                        </span>
                      </div>
                      <div style={{ height:6, background:"var(--surface)", borderRadius:6, overflow:"hidden" }}>
                        <div style={{ height:"100%", width:`${(s.revenue / maxRevSvc) * 100}%`, background:"var(--gold)", borderRadius:6 }} />
                      </div>
                      <div style={{ fontSize:11, color:"var(--text3)", marginTop:5 }}>{t("charts.topServices.count", { count: s.count })}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:170, color:"var(--text3)", fontSize:13 }}>
                  {tCommon("noData")}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"80px 0" }}>
          <TrendingUp size={32} style={{ color:"var(--text3)", marginBottom:12 }} />
          <p style={{ color:"var(--text2)", fontSize:14 }}>{t("emptyState.message")}</p>
        </div>
      )}
    </div>
  );
}
