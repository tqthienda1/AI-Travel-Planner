"use client";

import { useEffect, useState } from "react";

type VersionInfo = { commit: string; shortCommit: string };

export function FooterVersion() {
  const [info, setInfo] = useState<VersionInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/version", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { commit?: unknown; shortCommit?: unknown } | null) => {
        if (!active || !data) return;
        const commit = typeof data.commit === "string" ? data.commit : "unknown";
        const shortCommit =
          typeof data.shortCommit === "string" ? data.shortCommit : commit.slice(0, 7);
        setInfo({ commit, shortCommit });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!info) return null;
  return (
    <span className="footer-version" data-commit={info.commit}>
      Build {info.shortCommit}
    </span>
  );
}
