"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Users, UserRound, Clock,
  TrendingUp, Settings, LogOut,
  BarChart3, Sun, Moon, LayoutDashboard,
  Menu, X,
} from "lucide-react";
import { useAuth, logout } from "@/hooks/useAuth";
import { SalonProvider, isManager, useSalonContextQuery } from "@/hooks/useSalon";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { HayrliMark } from "@/components/HayrliLogo";

const NAV_GROUPS = [
  {
    groupKey: "main",
    items: [
      { href: "/dashboard",      itemKey: "overview",     icon: LayoutDashboard, managerOnly: true,  masterOnly: false },
      { href: "/schedule",       itemKey: "schedule",     icon: Clock,      managerOnly: true,  masterOnly: false },
    ],
  },
  {
    groupKey: "clientele",
    items: [
      { href: "/clients",        itemKey: "clients",      icon: UserRound,  managerOnly: false, masterOnly: false },
      // Services are self-managed by whoever is logged in — owners and
      // admins have their own price list too (they can also be the person
      // cutting), so the page has to be reachable regardless of role.
      { href: "/barbers",        itemKey: "barbers",      icon: Users,      managerOnly: true,  masterOnly: false },
    ],
  },
  {
    groupKey: "business",
    managerOnly: true,
    items: [
      { href: "/analytics",      itemKey: "analytics",    icon: BarChart3,  managerOnly: true,  masterOnly: false },
      { href: "/finance",        itemKey: "finance",      icon: TrendingUp, managerOnly: true,  masterOnly: false },
    ],
  },
];

// flat list used for route-blocking checks
const nav = NAV_GROUPS.flatMap(g => g.items);

// Shell, sidebar and main sizing live in globals.css (.shell / .sidebar /
// .shell-main) — below 1024px the sidebar turns into a drawer.
const S = {
  logo: { padding:"22px 18px 18px", borderBottom:"1px solid var(--border)" } as React.CSSProperties,
  logoRow: { display:"flex", alignItems:"center", gap:12 } as React.CSSProperties,
  logoIcon: {
    width:38, height:38, borderRadius:10, background:"var(--gold)",
    display:"flex", alignItems:"center", justifyContent:"center",
    overflow:"hidden", flexShrink:0,
  } as React.CSSProperties,
  nav: { flex:1, padding:"10px 8px", overflowY:"auto", display:"flex", flexDirection:"column", gap:1 } as React.CSSProperties,
  bottom: { padding:"8px", borderTop:"1px solid var(--border)", display:"flex", flexDirection:"column", gap:1 } as React.CSSProperties,
};

function NavBtn({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title?: string }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display:"flex", alignItems:"center", justifyContent:"center", gap:8, padding:"8px",
        borderRadius:"var(--radius)", background: hov ? "rgba(255,255,255,0.06)" : "transparent",
        border:"1px solid var(--border)", cursor:"pointer", color: hov ? "var(--text)" : "var(--text2)",
        fontSize:13, fontWeight:500, flex:1,
        transition:"background 0.15s, color 0.15s",
      }}
    >
      {children}
    </button>
  );
}

const THEME_KEY = "hayrli-crm-theme";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Nav");
  useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { data, isLoading, isError, error } = useSalonContextQuery();
  // Like the Hayrli apps: follow the system theme until the user picks one,
  // then remember the pick. The sidebar (and this toggle) only renders after
  // the salon query resolves on the client, so reading storage here can't
  // cause a hydration mismatch.
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") return saved === "dark";
    } catch { /* storage blocked — fall back to the system theme */ }
    return !window.matchMedia("(prefers-color-scheme: light)").matches;
  });
  function toggleTheme() {
    setDark((d) => {
      try { window.localStorage.setItem(THEME_KEY, d ? "light" : "dark"); } catch { /* ignore */ }
      return !d;
    });
  }

  useEffect(() => {
    document.documentElement.classList.toggle("light", !dark);
  }, [dark]);

  // Drawer state for phones / iPad portrait. Remembers the page it was opened
  // on, so navigating to another page closes it without an effect.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === pathname;
  const setMenuOpen = (open: boolean) => setMenuOpenOn(open ? pathname : null);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpenOn(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const status = (error as { response?: { status?: number } })?.response?.status;
  useEffect(() => {
    if (isError && status === 404) router.replace("/onboarding");
  }, [isError, status, router]);

  // 401 means the session expired (e.g. long inactivity) and the axios
  // interceptor's own token-refresh-then-logout already failed — send the
  // user straight to login instead of flashing the generic connection error.
  useEffect(() => {
    if (isError && status === 401) router.replace("/login");
  }, [isError, status, router]);

  const role = data?.role;
  useEffect(() => {
    if (!role) return;
    const manager = isManager(role);
    const blocked = nav.some((i) => {
      const match = pathname === i.href || pathname.startsWith(i.href + "/");
      if (!match) return false;
      if (i.managerOnly && !manager) return true;
      if (i.masterOnly && manager) return true;
      return false;
    });
    if (blocked) router.replace(manager ? "/dashboard" : "/clients");
  }, [role, pathname, router]);

  if (isLoading || (isError && (status === 404 || status === 401))) {
    return (
      <div style={{ display:"flex", height:"100vh", alignItems:"center", justifyContent:"center", background:"var(--bg)" }}>
        <div style={{
          width:32, height:32, borderRadius:"50%",
          border:"2px solid var(--border)", borderTopColor:"var(--gold)",
          animation:"spin 0.8s linear infinite",
        }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div style={{ display:"flex", height:"100vh", alignItems:"center", justifyContent:"center", background:"var(--bg)", padding:"0 24px" }}>
        <div style={{ textAlign:"center" }}>
          <p style={{ color:"var(--text)", fontWeight:600, marginBottom:4 }}>{t("loadError.title")}</p>
          <p style={{ color:"var(--text2)", fontSize:13 }}>{t("loadError.subtitle")}</p>
        </div>
      </div>
    );
  }

  const canManage = isManager(data.role);

  return (
    <SalonProvider value={data}>
      <div className="shell">

        <div className="sidebar-backdrop" data-open={menuOpen} onClick={() => setMenuOpen(false)} />

        <aside className="sidebar" data-open={menuOpen}>
          {/* Logo */}
          <div style={S.logo}>
            <div style={S.logoRow}>
              <div style={S.logoIcon}>
                {data.salon.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.salon.avatar_url} alt={data.salon.name} style={{ width:"100%", height:"100%", objectFit:"cover" }} />
                ) : (
                  <HayrliMark style={{ width:20, height:19, color:"var(--on-gold)" }} />
                )}
              </div>
              <div style={{ minWidth:0, flex:1 }}>
                <p style={{ color:"var(--text)", fontWeight:600, fontSize:13, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }} title={data.salon.name}>
                  {data.salon.name}
                </p>
              </div>
              <button
                className="sidebar-close"
                onClick={() => setMenuOpen(false)}
                aria-label={t("menu")}
                style={{ width:44, height:44, marginRight:-8, alignItems:"center", justifyContent:"center", background:"transparent", border:"none", color:"var(--text2)", cursor:"pointer", flexShrink:0 }}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Nav links */}
          <nav style={S.nav}>
            {NAV_GROUPS.filter(g => !g.managerOnly || canManage).map((group) => {
              const groupItems = group.items.filter(item => {
                if (item.managerOnly && !canManage) return false;
                if (item.masterOnly && canManage) return false;
                return true;
              });
              if (groupItems.length === 0) return null;
              return (
                <div key={group.groupKey} style={{ marginBottom: 4 }}>
                  <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".14em", color: "var(--text3)", padding: "12px 10px 5px", fontWeight: 600 }}>
                    {t(`groups.${group.groupKey}`)}
                  </div>
                  {groupItems.map(({ href, itemKey, icon: Icon }) => {
                    const active = pathname === href || pathname.startsWith(href + "/");
                    return <NavLink key={href} href={href} active={active} icon={Icon} label={t(`items.${itemKey}`)} />;
                  })}
                </div>
              );
            })}
          </nav>

          {/* Bottom */}
          <div style={S.bottom}>
            <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
              <NavBtn onClick={toggleTheme} title={dark ? t("lightTheme") : t("darkTheme")}>
                {dark ? <Sun size={14} /> : <Moon size={14} />}
              </NavBtn>
              <LanguageSwitcher />
              <LogoutBtn />
            </div>
            <Link
              href="/profile"
              style={{ display:"flex", alignItems:"center", gap:11, padding:"8px", border:"1px solid var(--border)", background:"var(--surface)", borderRadius:12, cursor:"pointer", textDecoration:"none" }}
            >
              <span style={{ width:34, height:34, flexShrink:0, borderRadius:9, background:"var(--gold-dim)", border:"1px solid var(--gold-dim2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:700, color:"var(--gold)" }}>
                {(data.salon.name || "?")[0].toUpperCase()}
              </span>
              <span style={{ flex:1, minWidth:0 }}>
                <span style={{ display:"block", fontWeight:600, fontSize:13, color:"var(--text)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                  {data.salon.name}
                </span>
                <span style={{ display:"block", fontSize:11, color:"var(--text3)" }}>
                  {data.role === "admin" ? t("admin") : data.role === "owner" ? t("owner") : t("master")}
                </span>
              </span>
            </Link>
          </div>
        </aside>

        <main className="shell-main">
          {/* Phones / iPad portrait only — hidden ≥1024px by globals.css */}
          <header className="topbar">
            <button
              onClick={() => setMenuOpen(true)}
              aria-label={t("menu")}
              aria-expanded={menuOpen}
              style={{ width:44, height:44, display:"flex", alignItems:"center", justifyContent:"center", marginLeft:-6, background:"transparent", border:"none", color:"var(--text)", cursor:"pointer", flexShrink:0 }}
            >
              <Menu size={22} />
            </button>
            <div style={{ ...S.logoIcon, width:30, height:30, borderRadius:8 }}>
              {data.salon.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.salon.avatar_url} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
              ) : (
                <HayrliMark style={{ width:16, height:15, color:"var(--on-gold)" }} />
              )}
            </div>
            <span style={{ flex:1, minWidth:0, color:"var(--text)", fontWeight:600, fontSize:15, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
              {data.salon.name}
            </span>
          </header>
          {children}
        </main>
      </div>
    </SalonProvider>
  );
}

function NavLink({ href, active, icon: Icon, label }: { href: string; active: boolean; icon: React.ElementType; label: string }) {
  const [hov, setHov] = useState(false);
  return (
    <Link
      href={href}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        position: "relative",
        display:"flex", alignItems:"center", gap:12, padding:"9px 11px",
        borderRadius:"var(--radius)", textDecoration:"none",
        color: active ? "var(--text)" : hov ? "var(--text)" : "var(--text2)",
        background: active ? "var(--gold-dim)" : hov ? "rgba(255,255,255,0.04)" : "transparent",
        fontSize:13, fontWeight: active ? 600 : 500,
        transition:"background 0.15s, color 0.15s",
      }}
    >
      {active && (
        <span style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", width: 3, height: 20, background: "var(--gold)", borderRadius: "0 3px 3px 0" }} />
      )}
      <Icon size={14} style={{ flexShrink:0, color: active ? "var(--gold)" : undefined }} />
      {label}
    </Link>
  );
}

function LogoutBtn() {
  const t = useTranslations("Nav");
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={logout}
      title={t("logout")}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display:"flex", alignItems:"center", justifyContent:"center", padding:"8px",
        borderRadius:"var(--radius)",
        background: hov ? "rgba(224,90,90,0.08)" : "transparent",
        border:"1px solid var(--border)", cursor:"pointer",
        color: hov ? "var(--red)" : "var(--text2)",
        flex:1,
        transition:"background 0.15s, color 0.15s",
      }}
    >
      <LogOut size={14} />
    </button>
  );
}
