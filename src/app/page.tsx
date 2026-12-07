import Link from "next/link";
import { Focus, Orbit } from "lucide-react";
import { FractalCanvas } from "@/components/canvas";
import { DestinationList } from "@/components/destinations";
import { heroView } from "@/config/destinations";
import { Button } from "@/components/ui/primitives";
export default function Home() {
  return (
    <main>
      <section className="hero">
        <div className="hero-art">
          <FractalCanvas
            view={heroView}
            poster="hero"
            label="An icy blue and copper spiral on the Mandelbrot boundary"
          />
        </div>
        <div className="hero-shade" />
        <div className="hero-inner">
          <p className="eyebrow">
            <Orbit size={17} /> The Mandelbrot set
          </p>
          <h1>
            Infinity.
            <br />
            Closer than ever.
          </h1>
          <p className="summary">
            Discover an extraordinary universe hidden inside one remarkably
            simple equation.
          </p>
          <Button asChild>
            <Link href="/explore">
              <Focus size={17} />
              Explore the infinite
            </Link>
          </Button>
        </div>
        <div className="hero-caption">
          <span>Spiral detail</span>
          <code>−0.7618 − 0.0847596i</code>
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <p className="kicker">The gallery</p>
            <h2>Places to begin.</h2>
          </div>
          <Link className="underlink" href="/gallery">
            View gallery
          </Link>
        </div>
        <DestinationList />
      </section>
      <section className="intro section">
        <div>
          <p className="kicker">The mathematics</p>
          <h2>
            One equation.
            <br />
            Endless possibilities.
          </h2>
        </div>
        <div>
          <div
            className="equation"
            aria-label="z sub n plus one equals z sub n squared plus c"
          >
            z<sub>n+1</sub> = z<sub>n</sub>
            <sup>2</sup> + c
          </div>
          <p>
            Start at zero. Square the result and add the same point, <em>c</em>,
            again and again. Color reveals how quickly the orbit escapes. Along
            the boundary, tiny changes uncover entire new patterns.
          </p>
        </div>
      </section>
      <footer>
        Fractal <span>Infinity, beautifully explored.</span>
      </footer>
    </main>
  );
}
