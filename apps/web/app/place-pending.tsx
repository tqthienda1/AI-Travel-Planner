"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import PageLoading from "./page-loading";

// Keep the HTTP status undecided until the server has checked the place ID.
export function PlacePending() {
  const { pending } = useLinkStatus();
  return pending
    ? createPortal(
        <div className="place-pending">
          <PageLoading />
        </div>,
        document.body,
      )
    : null;
}
