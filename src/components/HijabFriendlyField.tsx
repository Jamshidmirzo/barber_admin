"use client";

import { useTranslations } from "next-intl";

const CONDITIONS = ["femaleStylist", "privateRoom", "noPhotos"] as const;

/**
 * The owner's Hijob-friendly checkbox with the conditions they agree to by
 * ticking it. Korea only — callers decide when to render it.
 */
export default function HijabFriendlyField({
  checked, onChange, disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("HijabFriendly");
  return (
    <div style={{ border: `1px solid ${checked ? "var(--gold)" : "var(--border)"}`, borderRadius: "var(--radius)", padding: "14px 16px" }}>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: disabled ? "not-allowed" : "pointer" }}>
        <input
          type="checkbox" checked={checked} disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          style={{ width: 18, height: 18, margin: "1px 0 0", accentColor: "var(--gold)", flexShrink: 0 }}
        />
        <span style={{ color: "var(--text)", fontSize: 14, fontWeight: 600 }}>🧕 {t("label")}</span>
      </label>
      <p style={{ color: "var(--text2)", fontSize: 12.5, margin: "10px 0 6px" }}>{t("intro")}</p>
      <ul style={{ color: "var(--text2)", fontSize: 12.5, lineHeight: 1.7, margin: 0, paddingLeft: 18 }}>
        {CONDITIONS.map((c) => <li key={c}>{t(`conditions.${c}`)}</li>)}
      </ul>
      <p style={{ color: "var(--text3)", fontSize: 11.5, margin: "8px 0 0" }}>{t("hint")}</p>
    </div>
  );
}
