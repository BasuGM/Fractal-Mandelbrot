import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Navigation } from "@/components/navigation";
import "./globals.css";
export const metadata: Metadata = {
  title: "Fractal — Infinity, beautifully explored.",
  description:
    "Explore the Mandelbrot set in an interactive mathematical atlas.",
};
const appearance =
  "try{var m=localStorage.getItem('appearance');document.documentElement.dataset.theme=(m==='light'||(m==='system'&&matchMedia('(prefers-color-scheme: light)').matches))?'light':'dark'}catch{}";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={GeistSans.variable + " " + GeistMono.variable}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearance }} />
      </head>
      <body>
        <Navigation />
        {children}
      </body>
    </html>
  );
}
