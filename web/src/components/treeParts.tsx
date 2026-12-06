import { useState } from "react";

/** Shared pieces of the "JSON-explorer" tree look, used by TreeNav and anywhere else
 * (e.g. the settings list) that needs the same collapsible, monospace, guide-lined style. */

/** Alphabetical-by-name sort (case-insensitive) - used so every category in the
 * tree menu lists its items by name rather than by creation/insertion order. */
export function byName<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function Section({ title, onAdd, children }: { title: string; onAdd?: () => void; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: "0.02em" }}>{title}</strong>
        {onAdd && (
          <button onClick={onAdd} style={{ fontSize: "0.75rem", padding: "0.1rem 0.4rem", fontFamily: "inherit" }}>
            + add
          </button>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
}

/** A nested level, with a left guide line like a JSON/code tree explorer. */
export function Indent({ children }: { children: React.ReactNode }) {
  return <div style={{ marginLeft: "0.5rem", paddingLeft: "0.75rem", borderLeft: "1px solid #e0e0e0" }}>{children}</div>;
}

export function Row({
  label,
  selected,
  onClick,
  onToggle,
  expanded,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  onToggle?: () => void;
  expanded?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.3rem",
        padding: "0.1rem 0.25rem",
        borderRadius: 3,
        background: selected ? "#eef2ff" : hovered ? "#f6f6f6" : "transparent",
        cursor: "pointer",
      }}
    >
      {onToggle ? (
        <span onClick={onToggle} style={{ width: "0.9rem", display: "inline-block", color: "#888", userSelect: "none" }}>
          {expanded ? "▾" : "▸"}
        </span>
      ) : (
        <span style={{ width: "0.9rem", display: "inline-block" }} />
      )}
      <span onClick={onClick} style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {label}
      </span>
    </div>
  );
}

export function AddLeaf({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div onClick={onClick} style={{ color: "#2563eb", cursor: "pointer", padding: "0.1rem 0.25rem", marginTop: "0.1rem" }}>
      {label}
    </div>
  );
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <div style={{ color: "#999", padding: "0.1rem 0.25rem" }}>{children}</div>;
}

export const treeFontStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fontSize: "0.82rem",
  lineHeight: 1.5,
};
