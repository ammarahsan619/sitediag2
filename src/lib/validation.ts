// Shared input validation for SiteDiag forms.
// Goal: accept domain-like strings (with or without scheme/path), reject
// obvious junk like "car", "fallout", emails-without-@-domain, etc.

const TLD_RE = /\.[a-z]{2,}$/i;
// Accepts: example.com, sub.example.co.uk, https://example.com/path,
// optional :port, optional user@domain (for email/SMTP tabs).
const DOMAIN_RE =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export type DiagKind = "website" | "email" | "speed" | "smtp";

export function extractDomain(raw: string): string {
  let s = raw.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, "");
  if (s.includes("@")) s = s.split("@")[1] ?? s;
  s = s.replace(/\/.*$/, "").replace(/:\d+$/, "").replace(/\.$/, "");
  return s;
}

export function validateInput(
  raw: string,
  kind: DiagKind,
): { ok: true; domain: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Please enter a domain." };
  if (trimmed.length > 253) return { ok: false, error: "That's too long to be a domain." };
  if (/\s/.test(trimmed)) return { ok: false, error: "Domains can't contain spaces." };

  const domain = extractDomain(trimmed);
  if (!domain) return { ok: false, error: "Couldn't read a domain from that input." };
  if (!TLD_RE.test(domain)) {
    return {
      ok: false,
      error: `"${domain}" doesn't look like a domain. Try something like example.com.`,
    };
  }
  if (!DOMAIN_RE.test(domain)) {
    return {
      ok: false,
      error: `"${domain}" isn't a valid domain name.`,
    };
  }
  // Block local / non-routable suffixes
  if (/\.(local|localhost|test|invalid|example)$/i.test(domain)) {
    return { ok: false, error: `"${domain}" is a reserved name and can't be tested.` };
  }
  void kind; // currently same rules for all tabs
  return { ok: true, domain };
}
