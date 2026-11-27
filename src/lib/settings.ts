// Server settings read leniently: a mistyped value is logged and replaced, so it can never take the whole site down.
/** A port number from a setting, or the fallback when it is empty or not a port. */
export function port(
  raw: string | undefined,
  fallback: number,
  name: string,
): number {
  if (!raw?.trim()) return fallback;
  const n = Number(raw.trim());
  if (Number.isInteger(n) && n > 0 && n < 65536) return n;
  console.error(`settings: ${name} is not a port number, using ${fallback}`);
  return fallback;
}

/** off = same server, verify = checked certificate, encrypt = encrypted without the check. Anything else: verify. */
export function tls(raw: string | undefined): "verify" | "encrypt" | "off" {
  const v = raw?.trim().toLowerCase() ?? "";
  if (v === "verify" || v === "encrypt" || v === "off") return v;
  if (v === "") return "off";
  console.error(
    "settings: DB_TLS should be off, verify or encrypt; using verify",
  );
  return "verify";
}
