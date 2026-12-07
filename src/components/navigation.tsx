"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { create } from "zustand";
import { Check, Moon, Sun, Monitor } from "lucide-react";
import { Button, Menu, MenuClose } from "./ui/primitives";
type Theme = "dark" | "light" | "system";
const valid = (value: unknown): value is Theme =>
  value === "dark" || value === "light" || value === "system";
const useAppearance = create<{ mode: Theme; set: (v: Theme) => void }>(
  (set) => ({ mode: "dark", set: (mode) => set({ mode }) }),
);
export function Navigation() {
  const path = usePathname(),
    mode = useAppearance((s) => s.mode),
    set = useAppearance((s) => s.set);
  useEffect(() => {
    try {
      const value = localStorage.getItem("appearance");
      if (valid(value)) set(value);
    } catch {}
  }, [set]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      document.documentElement.dataset.theme =
        mode === "system" ? (media.matches ? "light" : "dark") : mode;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [mode]);
  const Icon = mode === "light" ? Sun : mode === "system" ? Monitor : Moon;
  return (
    <header className="nav">
      <div className="nav-inner">
        <Link href="/" className="brand" aria-label="Fractal home">
          <span className="brand-mark" aria-hidden="true">
            ✳
          </span>
          Fractal
        </Link>
        <nav aria-label="Main navigation">
          <Link
            href="/explore"
            aria-current={path === "/explore" ? "page" : undefined}
          >
            Explore
          </Link>
          <Link
            href="/gallery"
            aria-current={path === "/gallery" ? "page" : undefined}
          >
            Gallery
          </Link>
          <span className="divider" />
          <Menu
            label="Appearance"
            trigger={
              <Button variant="icon" aria-label="Appearance">
                <Icon size={17} />
              </Button>
            }
          >
            <p>Appearance</p>
            {(["dark", "light", "system"] as const).map((v) => (
              <MenuClose key={v} asChild>
                <button
                  className="option"
                  aria-pressed={mode === v}
                  onClick={() => {
                    set(v);
                    try {
                      localStorage.setItem("appearance", v);
                    } catch {}
                  }}
                >
                  {v}
                  {v === mode && <Check size={15} />}
                </button>
              </MenuClose>
            ))}
          </Menu>
        </nav>
      </div>
    </header>
  );
}
