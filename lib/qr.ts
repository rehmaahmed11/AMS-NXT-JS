import QRCode from "qrcode";

/**
 * Render a QR code as an inline SVG data URI so bills print without any
 * extra network request — important when the machine is offline.
 */
export function qrSvg(payload: string): string {
  try {
    const svg = QRCode.toString(payload, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#1c1a17", light: "#ffffff" },
    });
    // QRCode.toString returns a promise-like in some versions; guard for both
    if (typeof svg === "string") return svgToDataUri(svg);
    return "";
  } catch {
    return "";
  }
}

export async function qrSvgAsync(payload: string): Promise<string> {
  const svg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1a17", light: "#ffffff" },
  });
  return svgToDataUri(svg);
}

function svgToDataUri(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
