import "@fontsource-variable/hanken-grotesk";
import "./globals.css";
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f3f5fb" };
export const metadata = { title: "Campus Caller", description: "Live calling desk for college outreach" };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
