import { jsx as _jsx } from "react/jsx-runtime";
import { encode } from "uqr";
/** A QR code as one SVG path: no script, no image request, any CSP. */
export function QrCode({ text, title }) {
    const { data, size } = encode(text, { border: 2, ecc: "L" });
    let d = "";
    data.forEach((row, y) => row.forEach((on, x) => {
        if (on)
            d += `M${x} ${y}h1v1h-1z`;
    }));
    return (_jsx("svg", { role: "img", "aria-label": title, viewBox: `0 0 ${size} ${size}`, shapeRendering: "crispEdges", style: {
            width: "100%",
            maxWidth: 264,
            aspectRatio: "1",
            margin: "0 auto",
            display: "block",
            background: "#fff",
        }, children: _jsx("path", { d: d, fill: "#000" }) }));
}
//# sourceMappingURL=qr.js.map