import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Kiln Intelligence — Recommendations" };

// applies the saved light/dark choice (or ?theme=dark|light, which is then saved) before the first paint, so the page never flashes the wrong theme
const themeInit = `try{var q=new URLSearchParams(location.search).get("theme");if(q==="dark"||q==="light")localStorage.setItem("kiln-theme",q);var t=q||localStorage.getItem("kiln-theme");document.documentElement.dataset.theme=t==="dark"?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>{children}</body>
    </html>
  );
}
