import { ImageResponse } from "next/og"

export const alt = "PSAC Learning Hub — Mauritius History & Geography for Grades 4, 5 & 6"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 52%, #0f766e 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              background: "rgba(255,255,255,0.16)",
              border: "2px solid rgba(255,255,255,0.35)",
              borderRadius: "999px",
              padding: "10px 22px",
              fontSize: "24px",
              fontWeight: 700,
            }}
          >
            <span>Mauritius Primary Education • Grades 4, 5 & 6</span>
          </div>
          <div
            style={{
              display: "flex",
              gap: "8px",
            }}
          >
            <div style={{ width: "22px", height: "22px", borderRadius: "6px", background: "#ef4444" }} />
            <div style={{ width: "22px", height: "22px", borderRadius: "6px", background: "#2563eb", border: "1px solid #fff" }} />
            <div style={{ width: "22px", height: "22px", borderRadius: "6px", background: "#facc15" }} />
            <div style={{ width: "22px", height: "22px", borderRadius: "6px", background: "#22c55e" }} />
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "74px",
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: "-1.5px",
            }}
          >
            PSAC Learning Hub
          </div>
          <div
            style={{
              fontSize: "34px",
              fontWeight: 600,
              color: "#e0f2fe",
              lineHeight: 1.3,
              maxWidth: "980px",
            }}
          >
            Free Interactive History & Geography Quizzes, MIE Revision Units & Mauritius Map Explorer
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid rgba(255,255,255,0.25)",
            paddingTop: "24px",
            fontSize: "24px",
            color: "#f0f9ff",
          }}
        >
          <span>University of Mauritius • HEC (INT-2025-00135) • MIE Aligned</span>
          <span style={{ fontWeight: 800, color: "#fef08a" }}>www.grade6hg.com</span>
        </div>
      </div>
    ),
    { ...size }
  )
}
