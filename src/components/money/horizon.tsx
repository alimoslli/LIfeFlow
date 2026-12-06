import type { ReactNode } from "react";
import { weatherCloudStyle, type CloudWeather } from "@/components/skylings/cloud-tile";
import "./money-sky.css";

/** A horizon-headed section title: the heading, what it adds up to, then the line with a little water under it. */
export function HorizonHead({ title, aside, as: Tag = "h2" }: { title: ReactNode; aside?: ReactNode; as?: "h2" | "h3" }) {
  return (
    <div className="ms-hz">
      <Tag>{title}</Tag>
      {aside ? <span>{aside}</span> : null}
    </div>
  );
}

/** A real pixel cloud (the idea clouds' drawing) for a heads-up; the dark one only for real trouble, as the weather rules say. */
export function PixelCloud({ weather, index = 0 }: { weather: CloudWeather; index?: number }) {
  const s = weatherCloudStyle(index, weather);
  return <span className="ms-cloud" aria-hidden style={{ "--cloud-day": s["--cloud-day"], "--cloud-night": s["--cloud-night"] } as React.CSSProperties} />;
}
