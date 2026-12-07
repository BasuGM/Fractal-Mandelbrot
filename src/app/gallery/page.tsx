import { DestinationList } from "@/components/destinations";
export default function Gallery() {
  return (
    <main className="section gallery">
      <p className="kicker">Fractal gallery</p>
      <h1>Mathematical destinations.</h1>
      <p className="summary">
        Three views of one equation. Choose a location to explore its structure.
      </p>
      <DestinationList />
    </main>
  );
}
