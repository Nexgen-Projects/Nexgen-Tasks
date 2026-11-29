"use client";

import { useEffect } from "react";

export function MarkSeen() {
  useEffect(() => {
    fetch("/api/achievements/seen", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    })
      .then((res) => {
        if (res.ok) {
          window.dispatchEvent(new CustomEvent("achievements:seen"));
        }
      })
      .catch(() => {});
  }, []);

  return null;
}
