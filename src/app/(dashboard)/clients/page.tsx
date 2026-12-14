"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus, Search, UserRound, Download, ChevronRight, X } from "lucide-react";
import api, { parseApiError } from "@/lib/api";
import { useSalon, isManager } from "@/hooks/useSalon";
import { useIntlLocale } from "@/lib/locale";
import { useAdminCountry, currencyForCountry } from "@/hooks/useAdminCountry";

function fmtMoney(n: number, currency: string, locale: string) { return n.toLocaleString(locale) + " " + currency; }
function fmtDate(iso: string | null, locale: string) { if (!iso) return "—"; return new Date(iso).toLocaleDateString(locale, { day:"numeric", month:"short", year:"numeric" }); }
function initials(name: string) { return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2); }

const inp: React.CSSProperties = {
  background:"var(--bg)", color:"var(--text)", border:"1px solid var(--border)",
  borderRadius:"var(--radius)", padding:"9px 14px", fontSize:13, outline:"none",
  fontFamily:"var(--font-sans)",
};

export default function ClientsPage() {
  const { salon, role } = useSalon();
  if (!isManager(role)) return <PersonalClients />;
  return <CrmClients salonId={salon.id} />;
}

// ─── CRM View (manager) ───────────────────────────────────────────────────────

interface SalonClient {
  id: string; name: string; phone: string;
  total_visits: number; total_spent: number;
}
interface ClientPage { items: SalonClient[]; total: number; page: number; limit: number; }
type Sort = "visits" | "revenue";
const SORT_KEYS: Record<Sort, string> = { visits:"visits", revenue:"revenue" };

function CrmClients({ salonId }: { salonId: string }) {
  const t = useTranslations("Clients");
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const locale = useIntlLocale();
  const currency = currencyForCountry(useAdminCountry());
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("visits");
  const [exporting, setExporting] = useState(false);

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery<ClientPage>({
    queryKey:["salon-clients", salonId, debounced, sort],
    queryFn: ({ pageParam }) => api.get(`/salons/${salonId}/clients`, { params:{ search:debounced||undefined, sort, page:pageParam, limit:20 } }).then((r) => r.data),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => { const loaded = pages.reduce((n,p)=>n+p.items.length,0); return loaded < last.total ? last.page+1 : undefined; },
  });

  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);
  const total = data?.pages[0]?.total ?? 0;

  async function handleExport() {
    setExporting(true);
    try {
      const res = await api.get(`/salons/${salonId}/clients/export`, { params:{ search:debounced||undefined, sort }, responseType:"blob" });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement("a"); a.href = url; a.download = `clients_${new Date().toISOString().slice(0,10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch { /**/ } finally { setExporting(false); }
  }

  const cardS: React.CSSProperties = { background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius-lg)" };

  return (
    <div className="page">
      {/* Header */}
      <div className="page-head" style={{ alignItems:"center", marginBottom:24 }}>
        <div>
          <h1 style={{ fontFamily:"var(--font-display)", fontSize:24, fontWeight:600, color:"var(--text)", margin:0 }}>{t("title")}</h1>
          <p style={{ color:"var(--text2)", fontSize:13, marginTop:4 }}>{t("crm.subtitle", { count:total })}</p>
        </div>
        <button onClick={handleExport} disabled={exporting} style={{ display:"flex", alignItems:"center", gap:6, background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius)", color:"var(--text2)", padding:"9px 16px", fontSize:13, fontWeight:500, cursor:exporting ? "not-allowed" : "pointer", opacity:exporting ? 0.6 : 1 }}>
          <Download size={14} /> {exporting ? t("crm.exportingButton") : t("crm.exportButton")}
        </button>
      </div>

      <>
          {/* Filters */}
          <div style={{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap" }}>
            <div style={{ position:"relative", flex:1, minWidth:200 }}>
              <Search size={14} style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text3)", pointerEvents:"none" }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchPlaceholder")} style={{ ...inp, width:"100%", paddingLeft:36, boxSizing:"border-box" }} />
            </div>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} style={{ ...inp, minWidth:150 }}>
              {(Object.keys(SORT_KEYS) as Sort[]).map((s) => <option key={s} value={s}>{t(`crm.sort.${SORT_KEYS[s]}`)}</option>)}
            </select>
          </div>

          {/* Table */}
          {isLoading ? (
            <CrmSkeleton />
          ) : items.length === 0 ? (
            <EmptyState text={debounced ? t("emptyState.notFound") : t("emptyState.noClients")} />
          ) : (
            <div className="table-scroll" style={cardS}>
              <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
                <thead>
                  <tr style={{ borderBottom:"1px solid var(--border)" }}>
                    {[t("crm.table.name"), t("crm.table.phone"), t("crm.table.visits"), t("crm.table.revenue"), ""].map((h, i) => (
                      <th key={h || `col-${i}`} className={i === 1 ? "hide-sm" : undefined} style={{ textAlign: i >= 2 ? "right" : "left", color:"var(--text3)", fontWeight:600, fontSize:11, padding:"10px 16px", textTransform:"uppercase", letterSpacing:"0.05em" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id} onClick={() => router.push(`/clients/${c.id}`)} style={{ borderBottom:"1px solid var(--border)", cursor:"pointer" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                    >
                      <td style={{ padding:"12px 16px" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                          <div style={{ width:34, height:34, borderRadius:"50%", background:"var(--gold-dim)", color:"var(--gold)", fontWeight:700, fontSize:11, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{initials(c.name)}</div>
                          <span style={{ color:"var(--text)", fontWeight:500 }}>{c.name}</span>
                        </div>
                      </td>
                      <td className="hide-sm" style={{ padding:"12px 16px", color:"var(--text2)" }}>{c.phone}</td>
                      <td style={{ padding:"12px 16px", textAlign:"right", color:"var(--text)", fontWeight:600 }}>{c.total_visits}</td>
                      <td style={{ padding:"12px 16px", textAlign:"right", color:"var(--text2)" }}>{fmtMoney(c.total_spent, currency, locale)}</td>
                      <td style={{ padding:"12px 8px" }}><ChevronRight size={14} style={{ color:"var(--text3)" }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hasNextPage && (
            <div style={{ display:"flex", justifyContent:"center", marginTop:20 }}>
              <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage} style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius)", color:"var(--text2)", padding:"9px 24px", fontSize:13, cursor:isFetchingNextPage ? "not-allowed" : "pointer", opacity:isFetchingNextPage ? 0.6 : 1 }}>
                {isFetchingNextPage ? tCommon("loading") : t("crm.loadMore")}
              </button>
            </div>
          )}
      </>
    </div>
  );
}

function CrmSkeleton() {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
      {[1,2,3,4,5].map((i) => <div key={i} style={{ height:60, background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius-lg)", animation:"pulse 1.5s infinite" }} />)}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
    </div>
  );
}
function EmptyState({ text }: { text: string }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"80px 0", textAlign:"center" }}>
      <div style={{ width:56, height:56, borderRadius:"var(--radius-lg)", background:"var(--surface)", border:"1px solid var(--border)", display:"flex", alignItems:"center", justifyContent:"center", marginBottom:14 }}>
        <UserRound size={24} style={{ color:"var(--text3)" }} />
      </div>
      <p style={{ color:"var(--text2)", fontSize:14 }}>{text}</p>
    </div>
  );
}

// ─── Personal View (master) ───────────────────────────────────────────────────

interface Client {
  id: string; name: string; phone: string; notes: string | null;
  visit_count: number; last_visit_at: string | null; created_at: string;
}

function PersonalClients() {
  const t = useTranslations("Clients");
  const tCommon = useTranslations("Common");
  const qc = useQueryClient();
  const locale = useIntlLocale();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState({ name:"", phone:"", notes:"" });
  const [formErr, setFormErr] = useState("");

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 250); return () => clearTimeout(t); }, [search]);

  const { data, isLoading } = useQuery<{ items: Client[]; total: number }>({
    queryKey:["clients", debounced],
    queryFn: () => api.get("/clients", { params:{ search:debounced||undefined, limit:100, offset:0 } }).then((r) => r.data),
  });

  const createM = useMutation({
    mutationFn: (body: { name: string; phone: string; notes?: string }) => api.post("/clients", body),
    onSuccess: () => { qc.invalidateQueries({ queryKey:["clients"] }); setShowCreate(false); resetForm(); },
    onError: (e: unknown) => setFormErr(parseApiError(e)),
  });
  const updateM = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { name?: string; phone?: string; notes?: string } }) => api.put(`/clients/${id}`, body),
    onSuccess: () => { qc.invalidateQueries({ queryKey:["clients"] }); setEditing(null); },
    onError: (e: unknown) => setFormErr(parseApiError(e)),
  });
  const deleteM = useMutation({
    mutationFn: (id: string) => api.delete(`/clients/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey:["clients"] }); setEditing(null); },
  });

  function resetForm() { setForm({ name:"", phone:"", notes:"" }); setFormErr(""); }
  function openEdit(c: Client) { setEditing(c); setForm({ name:c.name, phone:c.phone, notes:c.notes ?? "" }); setFormErr(""); }

  const items = data?.items ?? [];

  return (
    <div className="page">
      <div className="page-head" style={{ alignItems:"center", marginBottom:24 }}>
        <div>
          <h1 style={{ fontFamily:"var(--font-display)", fontSize:24, fontWeight:600, color:"var(--text)", margin:0 }}>{t("title")}</h1>
          <p style={{ color:"var(--text2)", fontSize:13, marginTop:4 }}>{t("personal.subtitle", { count:data?.total ?? 0 })}</p>
        </div>
        <button onClick={() => { setShowCreate(true); resetForm(); }} style={{ display:"flex", alignItems:"center", gap:6, background:"var(--gold)", color:"var(--on-gold)", border:"none", borderRadius:"var(--radius)", padding:"9px 16px", fontSize:13, fontWeight:700, cursor:"pointer" }}>
          <Plus size={14} /> {tCommon("add")}
        </button>
      </div>

      <div style={{ position:"relative", marginBottom:16 }}>
        <Search size={14} style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"var(--text3)", pointerEvents:"none" }} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchPlaceholder")} style={{ width:"100%", background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius)", padding:"9px 14px 9px 36px", fontSize:13, color:"var(--text)", outline:"none", boxSizing:"border-box" }} />
      </div>

      {isLoading && <CrmSkeleton />}
      {!isLoading && items.length === 0 && <EmptyState text={debounced ? t("emptyState.notFound") : t("emptyState.noClients")} />}
      {!isLoading && items.length > 0 && (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {items.map((c) => (
            <div key={c.id} onClick={() => openEdit(c)} style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius-lg)", padding:14, display:"flex", alignItems:"center", gap:12, cursor:"pointer" }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--gold-dim2)")}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
            >
              <div style={{ width:40, height:40, borderRadius:"50%", background:"var(--gold-dim)", color:"var(--gold)", fontWeight:700, fontSize:13, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{initials(c.name)}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <p style={{ color:"var(--text)", fontWeight:500, fontSize:13, margin:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.name}</p>
                <p style={{ color:"var(--text2)", fontSize:12, margin:0 }}>{c.phone}</p>
              </div>
              <div style={{ textAlign:"right", flexShrink:0 }}>
                <p style={{ color:"var(--text2)", fontSize:13, margin:0 }}>{t("visitsCount", { count:c.visit_count })}</p>
                <p style={{ color:"var(--text3)", fontSize:12, margin:0 }}>{fmtDate(c.last_visit_at, locale)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <ModalBox title={t("personal.modal.createTitle")} onClose={() => setShowCreate(false)}>
          <ClientForm form={form} setForm={setForm} formErr={formErr} onSubmit={() => { setFormErr(""); createM.mutate({ name:form.name, phone:form.phone, notes:form.notes||undefined }); }} onCancel={() => setShowCreate(false)} loading={createM.isPending} submitLabel={t("personal.form.createSubmit")} />
        </ModalBox>
      )}

      {editing && (
        <ModalBox title={t("personal.modal.editTitle")} onClose={() => setEditing(null)}>
          <ClientForm form={form} setForm={setForm} formErr={formErr} onSubmit={() => { setFormErr(""); updateM.mutate({ id:editing.id, body:{ name:form.name, phone:form.phone, notes:form.notes||undefined } }); }} onCancel={() => setEditing(null)} loading={updateM.isPending} submitLabel={tCommon("save")} />
          <div style={{ marginTop:12, paddingTop:12, borderTop:"1px solid var(--border)" }}>
            <button onClick={() => { if (confirm(t("personal.deleteConfirm", { name:editing.name }))) deleteM.mutate(editing.id); }} disabled={deleteM.isPending} style={{ width:"100%", background:"none", border:"none", cursor:"pointer", color:"var(--red)", fontSize:13, padding:"8px 0", opacity:deleteM.isPending ? 0.5 : 1 }}>
              {deleteM.isPending ? t("personal.deletingButton") : t("personal.deleteButton")}
            </button>
          </div>
        </ModalBox>
      )}
    </div>
  );
}

function ModalBox({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-overlay" style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.65)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:70 }}>
      <div className="modal-box" style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--radius-lg)", width:"100%", maxWidth:420, padding:24 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <h2 style={{ color:"var(--text)", fontWeight:600, fontSize:16, margin:0 }}>{title}</h2>
          <button onClick={onClose} style={{ background:"none", border:"none", cursor:"pointer", color:"var(--text3)", display:"flex", alignItems:"center", justifyContent:"center", width:44, height:44, margin:-12 }}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const fldInp: React.CSSProperties = { width:"100%", background:"var(--bg)", color:"var(--text)", border:"1px solid var(--border)", borderRadius:"var(--radius)", padding:"9px 14px", fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:"var(--font-sans)" };

function ClientForm({ form, setForm, formErr, onSubmit, onCancel, loading, submitLabel }: {
  form: { name: string; phone: string; notes: string };
  setForm: React.Dispatch<React.SetStateAction<{ name: string; phone: string; notes: string }>>;
  formErr: string; onSubmit: () => void; onCancel: () => void; loading: boolean; submitLabel: string;
}) {
  const t = useTranslations("Clients");
  const tCommon = useTranslations("Common");
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
      {(["name","phone"] as const).map((field) => (
        <div key={field}>
          <label style={{ display:"block", fontSize:11, color:"var(--text2)", marginBottom:6 }}>{field === "name" ? t("personal.form.name") : t("personal.form.phone")}</label>
          <input value={form[field]} onChange={(e) => setForm((f) => ({ ...f, [field]:e.target.value }))} placeholder={field === "name" ? t("personal.form.namePlaceholder") : t("personal.form.phonePlaceholder")} style={fldInp} />
        </div>
      ))}
      <div>
        <label style={{ display:"block", fontSize:11, color:"var(--text2)", marginBottom:6 }}>{t("personal.form.notes")}</label>
        <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes:e.target.value }))} placeholder={t("personal.form.notesPlaceholder")} rows={2} style={{ ...fldInp, resize:"none" }} />
      </div>
      {formErr && <p style={{ color:"var(--red)", fontSize:12, background:"rgba(224,90,90,0.08)", borderRadius:"var(--radius)", padding:"8px 12px", margin:0 }}>{formErr}</p>}
      <div style={{ display:"flex", gap:10 }}>
        <button onClick={onCancel} style={{ flex:1, background:"var(--bg)", border:"1px solid var(--border)", borderRadius:"var(--radius)", color:"var(--text2)", fontSize:13, padding:"9px", cursor:"pointer" }}>{tCommon("cancel")}</button>
        <button onClick={onSubmit} disabled={loading || !form.name || !form.phone} style={{ flex:1, background:"var(--gold)", color:"var(--on-gold)", border:"none", borderRadius:"var(--radius)", fontSize:13, fontWeight:700, padding:"9px", cursor:(loading || !form.name || !form.phone) ? "not-allowed" : "pointer", opacity:(loading || !form.name || !form.phone) ? 0.5 : 1 }}>
          {loading ? t("personal.form.submitting") : submitLabel}
        </button>
      </div>
    </div>
  );
}
