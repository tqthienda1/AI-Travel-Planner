"use client";

import { useEffect, useRef, useState } from "react";

type Point = { lat: number; lon: number };
const zoom = 15;
const size = 256;
const height = 320;

// Web Mercator world pixels. Round the center once to keep adjacent tiles flush.
export function visibleTiles({ lat, lon }: Point, width: number) {
  const world = size * 2 ** zoom;
  const cx = Math.round(((lon + 180) / 360) * world);
  const cy = Math.round(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * world);
  if (width <= 0) return [];
  const tiles = [];
  for (let y = Math.floor((cy - height / 2) / size); y * size < cy + height / 2; y++) {
    for (let x = Math.floor((cx - width / 2) / size); x * size < cx + width / 2; x++) {
      tiles.push({ x, y, left: x * size - cx, top: y * size - cy });
    }
  }
  return tiles;
}

export function VisitMap(point: Point & { name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.ceil(entry.contentRect.width));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return (
    <figure style={{ margin: 0, minWidth: 0 }}>
      <div
        ref={container}
        style={{
          position: "relative",
          height,
          overflow: "hidden",
          borderRadius: 12,
          background: "#eeeae1",
        }}
      >
        {visibleTiles(point, width).map(({ x, y, left, top }) => (
          <img
            key={`${x}/${y}`}
            alt=""
            width={size}
            height={size}
            loading="lazy"
            referrerPolicy="origin"
            src={`https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`}
            onError={() => setFailed(true)}
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              marginLeft: left,
              marginTop: top,
              maxWidth: "none",
            }}
          />
        ))}
        <svg
          width="34"
          height="44"
          viewBox="0 0 34 44"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -100%)",
          }}
        >
          <title>{`Bản đồ ${point.name}`}</title>
          <path
            d="M17 42C14 38 1 26 1 17a16 16 0 1 1 32 0c0 9-13 21-16 25Z"
            fill="#ad3520"
            stroke="white"
            strokeWidth="2"
          />
          <circle cx="17" cy="17" r="6" fill="white" />
        </svg>
        <a
          href="https://www.openstreetmap.org/copyright"
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            background: "white",
            color: "#164036",
            padding: "3px 6px",
            fontSize: 12,
          }}
        >
          © OpenStreetMap contributors
        </a>
      </div>
      <figcaption>
        {failed && <output>Không tải được một phần bản đồ. </output>}
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lon}`}
          target="_blank"
          rel="noreferrer"
        >
          Mở {point.name} trên Google Maps ↗
        </a>
      </figcaption>
    </figure>
  );
}
