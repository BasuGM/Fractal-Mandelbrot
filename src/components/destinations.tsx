import Link from "next/link";
import { destinations } from "@/config/destinations";
import { viewLink } from "@/config/view";
import { FractalCanvas } from "./canvas";
export function DestinationList() {
  return (
    <div className="destinations">
      {destinations.map((d) => (
        <Link href={viewLink(d.view)} className="destination" key={d.title}>
          <div className="plate">
            <FractalCanvas
              view={d.view}
              poster={d.image}
              label={d.title + " in the " + d.view.palette.name + " palette"}
            />
          </div>
          <div className="plate-caption">
            <h3>{d.title}</h3>
            <span>{d.view.palette.name}</span>
          </div>
          <p>{d.description}</p>
        </Link>
      ))}
    </div>
  );
}
