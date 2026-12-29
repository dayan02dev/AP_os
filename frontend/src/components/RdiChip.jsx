// RdiChip — marks an RDI Scheme application (a VIP application that also
// applied for RDI; it stays in the VIP track). Rendered beside the track label
// wherever an application appears, only when the row's `is_rdi` is true.

const RDI_CHIP_STYLE = {
  marginLeft: 6, fontSize: 10, fontWeight: 700, letterSpacing: "0.04em",
  background: "#e6f7f3", border: "1px solid #a9ddd0", color: "#0b6b57",
  borderRadius: 999, padding: "1px 7px", verticalAlign: "middle",
  whiteSpace: "nowrap", display: "inline-block", lineHeight: 1.5,
};

export default function RdiChip({ label = "RDI", className = "os-chip", style }) {
  return (
    <span
      className={className}
      data-testid="rdi-chip"
      title="RDI Scheme application (part of VIP)"
      style={{ ...RDI_CHIP_STYLE, ...style }}
    >
      {label}
    </span>
  );
}
