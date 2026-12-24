"use client";
import { useEffect } from "react";
import { shell } from "./shell";
export default function DemoShell() {
  useEffect(() => {
    if (document.getElementById("rtp-runtime")) return;
    const script = document.createElement("script");
    script.id = "rtp-runtime";
    script.src = "/demo-runtime.js";
    document.body.appendChild(script);
  }, []);
  return <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: shell }} />;
}
