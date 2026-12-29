import type { Viewport } from "next";
import "./wrapped.css";

export const viewport: Viewport = { themeColor: "#050505", viewportFit: "cover" };
export default function WrappedLayout({ children }: { children: React.ReactNode }) { return children; }
