import { ImageResponse } from "next/og";

export const alt = "fundsCircle: a savings circle on Solana where the pot sits in a program, not in someone's pocket";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SEATS = [
  { x: 0, y: -1, fill: "#e9a62a" },
  { x: 1, y: 0, fill: "#2f7d5b" },
  { x: 0, y: 1, fill: "#2f7d5b" },
  { x: -1, y: 0, fill: "#f3f5f2" },
];

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#f3f5f2", color: "#16302f", padding: 80 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 40 }}>
          <div style={{ fontSize: 40, fontWeight: 700 }}>fundsCircle</div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, marginTop: 28 }}>Save together. Everyone gets the whole pot once.</div>
          <div style={{ fontSize: 32, color: "#46605d", marginTop: 32 }}>A savings circle where the money sits in a Solana program.</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: 360, height: 360, borderRadius: 180, border: "10px solid #c9d3cf" }}>
          {SEATS.map((s, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                width: 84,
                height: 84,
                borderRadius: 42,
                background: s.fill,
                border: s.fill === "#f3f5f2" ? "6px solid #b03a48" : "none",
                left: 360 / 2 - 42 - 10 + s.x * 138,
                top: 360 / 2 - 42 - 10 + s.y * 138,
              }}
            />
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
