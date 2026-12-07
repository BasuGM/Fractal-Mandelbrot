import { Suspense } from "react";
import { Explorer } from "@/components/explorer";
export default function Explore() {
  return (
    <Suspense
      fallback={<main className="studio">Opening Fractal Studio…</main>}
    >
      <Explorer />
    </Suspense>
  );
}
