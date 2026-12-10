"use client";

import { useEffect, useState } from "react";

function readCsrfCookie() {
  if (typeof document === "undefined") return "";
  const prefix = "ams_csrf=";
  const part = document.cookie.split("; ").find((value) => value.startsWith(prefix));
  return part ? decodeURIComponent(part.slice(prefix.length)) : "";
}

/** Hidden double-submit token for every mutating server-action form. */
export default function CsrfInput() {
  const [token, setToken] = useState("");
  useEffect(() => setToken(readCsrfCookie()), []);
  return <input type="hidden" name="_csrf" value={token} readOnly />;
}
