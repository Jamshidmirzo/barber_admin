"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, Building2, X, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import api from "@/lib/api";
import { logout } from "@/hooks/useAuth";
import { isManager, useSalon, type SalonContextData } from "@/hooks/useSalon";
import HijabFriendlyField from "@/components/HijabFriendlyField";
import { useProfileQuery, type Profile } from "@/hooks/useProfile";
import { useSpecializationsQuery, useSpecializationLabel } from "@/hooks/useSpecializations";

const BIO_MAX_LENGTH = 500;

const inp: React.CSSProperties = {
  width: "100%", padding: "11px 13px",
  background: "var(--surface)", border: "1px solid var(--border)",
  borderRadius: "var(--radius)", color: "var(--text)",
  fontSize: 14, outline: "none", fontFamily: "inherit",
};

const label: React.CSSProperties = {
  display: "block", fontSize: 11.5, color: "var(--text2)",
  marginBottom: 7, letterSpacing: ".02em",
};

export default function ProfilePage() {
  const t = useTranslations("Profile");
  const { data: specs } = useSpecializationsQuery();
  const specById = useMemo(() => new Map((specs ?? []).map((s) => [s.id, s])), [specs]);
  const specLabelFor = useSpecializationLabel();
  // Falls back to the raw id for values saved before this catalog existed,
  // or before /specializations has loaded — instead of throwing.
  const specLabel = (id: string) => specLabelFor(specById.get(id), id);
  const { salon, role } = useSalon();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", last_name: "", bio: "" });
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [specQuery, setSpecQuery] = useState("");
  const [saved, setSaved] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const { data, isLoading } = useProfileQuery();

  // Adjusting state on a prop/query change, not synchronizing with an
  // external system — done during render (React's documented pattern for
  // this) rather than in an effect, so the form still stays user-editable
  // after this initial sync instead of being clobbered on every refetch.
  const [syncedData, setSyncedData] = useState(data);
  if (data && data !== syncedData) {
    setSyncedData(data);
    setForm({
      name: data.name ?? "",
      last_name: data.last_name ?? "",
      bio: data.bio ?? "",
    });
    setSpecializations(data.specializations);
  }

  const specMatches = useMemo(() => {
    const q = specQuery.trim().toLowerCase();
    if (!q || !specs) return [];
    return specs
      .filter((s) => !specializations.includes(s.id) && specLabel(s.id).toLowerCase().includes(q))
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specQuery, specializations, specs]);

  function addSpecialization(id: string) {
    setSpecializations((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSpecQuery("");
  }

  function removeSpecialization(id: string) {
    setSpecializations((prev) => prev.filter((s) => s !== id));
  }

  const saveMutation = useMutation({
    mutationFn: () => api.put("/profile", {
      name: form.name.trim() || null,
      last_name: form.last_name.trim() || null,
      bio: form.bio.trim() || null,
      specializations,
    }),
    onSuccess: (res) => {
      // Write the server's response straight into the cache instead of
      // invalidating — we just saved this data, no need for a follow-up GET.
      qc.setQueryData<Profile>(["profile"], (prev) => ({ ...(prev as Profile), ...res.data }));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  function set(k: keyof typeof form, v: string) {
    setForm((prev) => ({ ...prev, [k]: v }));
  }

  const tHijab = useTranslations("HijabFriendly");
  const hijabMutation = useMutation({
    mutationFn: (value: boolean) => api.patch(`/salons/${salon.id}`, { hijab_friendly: value }),
    onSuccess: (res) => {
      qc.setQueryData<SalonContextData>(["salon-context"], (prev) => (prev ? { ...prev, salon: res.data } : prev));
    },
  });

  // Owner: this account owns the salon, so deleting it cascades away the
  // whole business (server-side, see profile_service.delete_account) — the
  // salon name is the confirm phrase so that blast radius is unmistakable.
  // Non-owner staff only take their own account down with them.
  const deleteConfirmPhrase = role === "owner" ? salon.name : t("dangerZone.deleteButton");
  const deleteAccountMutation = useMutation({
    mutationFn: () => api.delete("/profile"),
    onSuccess: () => logout(),
  });

  if (isLoading) {
    return (
      <div className="page">
        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: 28, maxWidth: 620, animation: "pulse 1.5s infinite" }}>
          <div style={{ width: 72, height: 72, borderRadius: "50%", background: "var(--border)", marginBottom: 20 }} />
          <div style={{ height: 18, background: "var(--border)", borderRadius: 4, width: 160, marginBottom: 10 }} />
          <div style={{ height: 14, background: "var(--border)", borderRadius: 4, width: 120 }} />
        </div>
        <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
      </div>
    );
  }

  if (!data) return null;

  // Kakao gives no real phone number without a Business-review-gated scope
  // (see backend's auth_service.kakao_login) — a synthetic "kakao:<id>"
  // placeholder is stored instead, purely so `phone` can stay NOT NULL /
  // unique. It was never meant to be shown to the user as their phone.
  const phone = data.phone ?? "";
  const isKakaoPlaceholderPhone = phone.startsWith("kakao:");
  const fullName = [data.name, data.last_name].filter(Boolean).join(" ") || "—";
  const initials = fullName !== "—"
    ? fullName.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)
    : isKakaoPlaceholderPhone ? "K" : phone.slice(-2);

  return (
    <div className="page">
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 600, color: "var(--text)", margin: "0 0 28px" }}>
        {t("title")}
      </h1>

      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: "var(--card-pad)", maxWidth: 620 }}>

        {/* Avatar + name */}
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 26, paddingBottom: 22, borderBottom: "1px solid var(--border)" }}>
          <div style={{
            width: 72, height: 72, borderRadius: 20,
            background: "var(--gold-dim)", color: "var(--gold)",
            fontWeight: 700, fontSize: 26, display: "flex",
            alignItems: "center", justifyContent: "center", overflow: "hidden", flexShrink: 0,
          }}>
            {data.photo_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={data.photo_url} alt={fullName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 600, color: "var(--text)", overflowWrap: "anywhere" }}>
              {fullName}
            </div>
            <div style={{ fontSize: 13, color: "var(--text2)", marginTop: 3 }}>
              {isKakaoPlaceholderPhone ? t("kakaoLinkedLabel") : phone}
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="grid-2" style={{ gap: 14, marginBottom: 14 }}>
          <div>
            <label style={label}>{t("fields.firstName")}</label>
            <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder={t("placeholders.firstName")} style={inp} />
          </div>
          <div>
            <label style={label}>{t("fields.lastName")}</label>
            <input value={form.last_name} onChange={(e) => set("last_name", e.target.value)} placeholder={t("placeholders.lastName")} style={inp} />
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={label}>{t("fields.phone")}</label>
          <input
            value={isKakaoPlaceholderPhone ? "" : phone}
            placeholder={isKakaoPlaceholderPhone ? t("placeholders.phone") : undefined}
            disabled
            style={{ ...inp, opacity: 0.5, cursor: "not-allowed" }}
          />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={label}>{t("fields.specializations")}</label>
          {specializations.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              {specializations.map((s) => (
                <span key={s} style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "5px 6px 5px 6px", borderRadius: 999,
                  background: "var(--gold-dim)", color: "var(--gold)",
                  fontSize: 12.5, fontWeight: 600,
                }}>
                  {specById.get(s)?.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={specById.get(s)!.image_url!}
                      alt=""
                      style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }}
                    />
                  )}
                  {specLabel(s)}
                  <button
                    type="button" onClick={() => removeSpecialization(s)}
                    aria-label={`${t("specializations.remove")}: ${specLabel(s)}`}
                    style={{
                      display: "flex", alignItems: "center", justifyContent: "center",
                      width: 22, height: 22, borderRadius: "50%", border: "none",
                      background: "rgba(0,0,0,0.15)", color: "inherit", cursor: "pointer", padding: 0,
                    }}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div style={{ position: "relative" }}>
            <input
              value={specQuery}
              onChange={(e) => setSpecQuery(e.target.value)}
              placeholder={t("placeholders.specializationsSearch")}
              style={inp}
            />
            {specQuery.trim().length > 0 && (
              <div style={{
                position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, zIndex: 5,
                background: "var(--card)", border: "1px solid var(--border)",
                borderRadius: "var(--radius)", overflow: "hidden",
                boxShadow: "0 12px 24px rgba(0,0,0,0.18)",
              }}>
                {specMatches.length > 0 ? specMatches.map((s, i) => (
                  <button
                    key={s.id} type="button" onClick={() => addSpecialization(s.id)}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                      padding: "8px 14px", background: "transparent", border: "none",
                      borderBottom: i < specMatches.length - 1 ? "1px solid var(--border)" : "none",
                      color: "var(--text)", fontSize: 13, cursor: "pointer",
                    }}
                  >
                    {s.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={s.image_url}
                        alt=""
                        style={{ width: 28, height: 28, borderRadius: 7, objectFit: "cover", flexShrink: 0 }}
                      />
                    ) : (
                      <span style={{ width: 28, height: 28, borderRadius: 7, background: "var(--border)", flexShrink: 0 }} />
                    )}
                    {specLabel(s.id)}
                  </button>
                )) : (
                  <div style={{ padding: "10px 14px", color: "var(--text3)", fontSize: 12.5 }}>
                    {t("specializations.noResults")}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={label}>{t("fields.bio")}</label>
          <textarea
            value={form.bio}
            onChange={(e) => set("bio", e.target.value.slice(0, BIO_MAX_LENGTH))}
            rows={3}
            maxLength={BIO_MAX_LENGTH}
            placeholder={t("placeholders.bio")}
            style={{ ...inp, resize: "vertical", fontFamily: "inherit" }}
          />
          <div style={{ textAlign: "right", fontSize: 11, color: "var(--text3)", marginTop: 4 }}>
            {t("bioCounter", { count: form.bio.length, max: BIO_MAX_LENGTH })}
          </div>
        </div>

        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "12px 26px", background: "var(--gold)", color: "var(--on-gold)",
            border: "none", borderRadius: "var(--radius)",
            cursor: "pointer", fontWeight: 700, fontSize: 13,
            opacity: saveMutation.isPending ? 0.6 : 1,
          }}
        >
          <Save size={14} />
          {saved ? t("save.saved") : saveMutation.isPending ? t("save.saving") : t("save.idle")}
        </button>

        {saveMutation.isError && (
          <p style={{ color: "var(--red)", fontSize: 12, marginTop: 10 }}>
            {t("saveError")}
          </p>
        )}
      </div>

      {/* Business info — captured at registration */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: "var(--card-pad)", maxWidth: 620, marginTop: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
          <Building2 size={16} style={{ color: "var(--gold)" }} />
          <span style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 600, color: "var(--text)" }}>
            {t("business.title")}
          </span>
        </div>

        <div className="grid-2" style={{ gap: 14, marginBottom: data.country === "kr" ? 14 : 0 }}>
          <div>
            <label style={label}>{t("business.salonName")}</label>
            <input value={salon.name} disabled style={{ ...inp, opacity: 0.5, cursor: "not-allowed" }} />
          </div>
          <div>
            <label style={label}>{t("business.address")}</label>
            <input value={salon.address ?? "—"} disabled style={{ ...inp, opacity: 0.5, cursor: "not-allowed" }} />
          </div>
        </div>

        {data.country === "kr" && (
          <div>
            <label style={label}>{t("business.brn")}</label>
            <input value={salon.business_registration_number ?? "—"} disabled style={{ ...inp, opacity: 0.5, cursor: "not-allowed" }} />
          </div>
        )}

        {data.country === "kr" && isManager(role) && (
          <div style={{ marginTop: 14 }}>
            <HijabFriendlyField
              checked={hijabMutation.isPending ? hijabMutation.variables : salon.hijab_friendly}
              onChange={(value) => hijabMutation.mutate(value)}
              disabled={hijabMutation.isPending || salon.hijab_friendly_blocked}
            />
            {(salon.hijab_friendly_blocked || hijabMutation.isError) && (
              <p style={{ color: "var(--red)", fontSize: 12, marginTop: 8 }}>
                {salon.hijab_friendly_blocked ? tHijab("blocked") : tHijab("error")}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Danger zone — self-service account deletion (DELETE /profile) */}
      <div style={{ background: "var(--card)", border: "1px solid rgba(224,90,90,0.35)", borderRadius: "var(--radius-lg)", padding: "var(--card-pad)", maxWidth: 620, marginTop: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <AlertTriangle size={16} style={{ color: "var(--red)" }} />
          <span style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 600, color: "var(--text)" }}>
            {t("dangerZone.title")}
          </span>
        </div>
        <p style={{ fontSize: 13, color: "var(--text2)", lineHeight: 1.6, margin: "0 0 18px" }}>
          {role === "owner"
            ? t("dangerZone.ownerWarning", { name: salon.name })
            : t("dangerZone.staffWarning")}
        </p>
        <button
          onClick={() => { setDeleteConfirmText(""); setShowDeleteModal(true); }}
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "11px 22px", background: "transparent", color: "var(--red)",
            border: "1px solid var(--red)", borderRadius: "var(--radius)",
            cursor: "pointer", fontWeight: 700, fontSize: 13,
          }}
        >
          {t("dangerZone.deleteButton")}
        </button>
      </div>

      {showDeleteModal && (
        <div className="modal-overlay" style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 70,
        }}>
          <div className="modal-box" style={{
            background: "var(--surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", width: "100%", maxWidth: 440, padding: "var(--card-pad)",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 style={{ color: "var(--red)", fontSize: 17, fontWeight: 600, margin: 0 }}>{t("dangerZone.modalTitle")}</h2>
              <button
                onClick={() => setShowDeleteModal(false)}
                disabled={deleteAccountMutation.isPending}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text2)", width: 44, height: 44, margin: -12, display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: 13, color: "var(--text2)", lineHeight: 1.6, margin: "0 0 18px" }}>
              {role === "owner"
                ? t("dangerZone.ownerWarning", { name: salon.name })
                : t("dangerZone.staffWarning")}
            </p>

            <label style={label}>{t("dangerZone.confirmLabel", { phrase: deleteConfirmPhrase })}</label>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              disabled={deleteAccountMutation.isPending}
              style={inp}
              autoFocus
            />

            {deleteAccountMutation.isError && (
              <p style={{ color: "var(--red)", fontSize: 12, marginTop: 10 }}>
                {t("dangerZone.errorMessage")}
              </p>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button
                onClick={() => setShowDeleteModal(false)}
                disabled={deleteAccountMutation.isPending}
                style={{
                  flex: 1, padding: "11px 0", background: "transparent", color: "var(--text2)",
                  border: "1px solid var(--border)", borderRadius: "var(--radius)",
                  cursor: "pointer", fontWeight: 600, fontSize: 13,
                }}
              >
                {t("dangerZone.cancelButton")}
              </button>
              <button
                onClick={() => deleteAccountMutation.mutate()}
                disabled={deleteConfirmText !== deleteConfirmPhrase || deleteAccountMutation.isPending}
                style={{
                  flex: 1, padding: "11px 0", background: "var(--red)", color: "#fff",
                  border: "none", borderRadius: "var(--radius)",
                  cursor: deleteConfirmText !== deleteConfirmPhrase ? "not-allowed" : "pointer",
                  fontWeight: 700, fontSize: 13,
                  opacity: deleteConfirmText !== deleteConfirmPhrase || deleteAccountMutation.isPending ? 0.5 : 1,
                }}
              >
                {deleteAccountMutation.isPending ? t("dangerZone.deletingButton") : t("dangerZone.confirmButton")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
