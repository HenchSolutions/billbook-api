import { fileURLToPath } from "node:url";
import { Font } from "@react-pdf/renderer";

let notoSansRegistered = false;

/** Register Noto Sans once for @react-pdf/renderer documents. */
export function registerNotoSansForPdf(): void {
  if (notoSansRegistered) return;
  const notoSansPath = fileURLToPath(new URL("../assets/fonts/NotoSans.ttf", import.meta.url));
  // One upright font file; without an italic entry any italic text makes the whole PDF fail.
  Font.register({
    family: "NotoSans",
    fonts: [{ src: notoSansPath }, { src: notoSansPath, fontStyle: "italic" }],
  });
  notoSansRegistered = true;
}
