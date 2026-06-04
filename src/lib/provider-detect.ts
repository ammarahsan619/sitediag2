// Pattern-based hosting & email provider detection.
// Pure data + functions — safe to import on client or server.

export interface ProviderMatch {
  name: string;
  category: "hosting" | "dns" | "email" | "cdn";
  hint: string;
}

const NS_PATTERNS: { re: RegExp; match: ProviderMatch }[] = [
  { re: /cloudflare\.com/i, match: { name: "Cloudflare", category: "dns", hint: "Manage DNS in the Cloudflare dashboard → DNS → Records." } },
  { re: /awsdns/i, match: { name: "AWS Route 53", category: "dns", hint: "Manage records in Route 53 → Hosted zones." } },
  { re: /vercel-dns|vercel\.com/i, match: { name: "Vercel", category: "hosting", hint: "Manage DNS in Vercel → Project → Settings → Domains." } },
  { re: /netlify\.com/i, match: { name: "Netlify", category: "hosting", hint: "Manage DNS in Netlify → Domains." } },
  { re: /domaincontrol\.com|godaddy/i, match: { name: "GoDaddy", category: "dns", hint: "Manage DNS in GoDaddy → My Products → Domain → DNS." } },
  { re: /registrar-servers\.com|namecheap/i, match: { name: "Namecheap", category: "dns", hint: "Manage DNS in Namecheap → Domain List → Advanced DNS." } },
  { re: /hetzner/i, match: { name: "Hetzner", category: "hosting", hint: "Manage DNS in the Hetzner DNS Console." } },
  { re: /ovh\.net|ovh\.com/i, match: { name: "OVH", category: "hosting", hint: "Manage DNS in the OVH Control Panel → Domains." } },
  { re: /digitalocean/i, match: { name: "DigitalOcean", category: "hosting", hint: "Manage DNS in DigitalOcean → Networking → Domains." } },
  { re: /squarespace|squarespacedns/i, match: { name: "Squarespace", category: "hosting", hint: "Manage DNS in Squarespace → Settings → Domains." } },
  { re: /wixdns|wix\.com/i, match: { name: "Wix", category: "hosting", hint: "Manage DNS in Wix → Domains → Advanced." } },
  { re: /shopify/i, match: { name: "Shopify", category: "hosting", hint: "Manage DNS in Shopify Admin → Settings → Domains." } },
  { re: /hostinger/i, match: { name: "Hostinger", category: "hosting", hint: "Manage DNS in hPanel → Domains → DNS / Nameservers." } },
  { re: /siteground/i, match: { name: "SiteGround", category: "hosting", hint: "Manage DNS in Site Tools → Domain → DNS Zone Editor." } },
  { re: /bluehost/i, match: { name: "Bluehost", category: "hosting", hint: "Manage DNS in Bluehost → Domains → DNS." } },
  { re: /dreamhost/i, match: { name: "DreamHost", category: "hosting", hint: "Manage DNS in DreamHost panel → Manage Domains → DNS." } },
  { re: /name\.com/i, match: { name: "Name.com", category: "dns", hint: "Manage DNS in Name.com → My Domains → DNS." } },
  { re: /gandi\.net/i, match: { name: "Gandi", category: "dns", hint: "Manage DNS in Gandi → Domain → DNS records." } },
  { re: /porkbun/i, match: { name: "Porkbun", category: "dns", hint: "Manage DNS in Porkbun → Domain Management → DNS." } },
];

const MX_PATTERNS: { re: RegExp; match: ProviderMatch }[] = [
  { re: /aspmx.*google\.com|googlemail\.com/i, match: { name: "Google Workspace", category: "email", hint: "Manage email in admin.google.com → Apps → Google Workspace → Gmail." } },
  { re: /outlook\.com|protection\.outlook\.com|office365/i, match: { name: "Microsoft 365", category: "email", hint: "Manage email in admin.microsoft.com → Exchange." } },
  { re: /zoho\.(com|eu)/i, match: { name: "Zoho Mail", category: "email", hint: "Manage email in mailadmin.zoho.com." } },
  { re: /protonmail\.ch|proton\.me/i, match: { name: "Proton Mail", category: "email", hint: "Manage email in account.proton.me." } },
  { re: /messagingengine\.com/i, match: { name: "Fastmail", category: "email", hint: "Manage email in app.fastmail.com → Settings → Domains." } },
  { re: /icloud\.com|mail\.me\.com/i, match: { name: "iCloud Mail", category: "email", hint: "Manage at iCloud.com → Custom Email Domain." } },
  { re: /yandex/i, match: { name: "Yandex Mail", category: "email", hint: "Manage email at connect.yandex.com." } },
  { re: /amazonses|amazonaws/i, match: { name: "Amazon SES", category: "email", hint: "Manage in AWS Console → SES → Verified identities." } },
  { re: /mailgun/i, match: { name: "Mailgun", category: "email", hint: "Manage at app.mailgun.com → Sending → Domains." } },
  { re: /sendgrid/i, match: { name: "SendGrid", category: "email", hint: "Manage at app.sendgrid.com → Settings → Sender Authentication." } },
  { re: /postmark/i, match: { name: "Postmark", category: "email", hint: "Manage at account.postmarkapp.com → Sending domains." } },
  { re: /mimecast/i, match: { name: "Mimecast", category: "email", hint: "Manage in the Mimecast Administration Console." } },
  { re: /pphosted|proofpoint/i, match: { name: "Proofpoint", category: "email", hint: "Configure via your Proofpoint admin portal." } },
  { re: /titan\.email|hostinger/i, match: { name: "Titan / Hostinger Email", category: "email", hint: "Manage at app.titan.email." } },
];

const HEADER_PATTERNS: { re: RegExp; match: ProviderMatch }[] = [
  { re: /cloudflare/i, match: { name: "Cloudflare", category: "cdn", hint: "Traffic is proxied through Cloudflare's CDN." } },
  { re: /vercel/i, match: { name: "Vercel", category: "hosting", hint: "Hosted on Vercel's edge network." } },
  { re: /netlify/i, match: { name: "Netlify", category: "hosting", hint: "Hosted on Netlify." } },
  { re: /github\.com|github\.io/i, match: { name: "GitHub Pages", category: "hosting", hint: "Hosted on GitHub Pages." } },
  { re: /fly\.io/i, match: { name: "Fly.io", category: "hosting", hint: "Hosted on Fly.io." } },
  { re: /render\.com/i, match: { name: "Render", category: "hosting", hint: "Hosted on Render." } },
  { re: /nginx/i, match: { name: "Nginx", category: "hosting", hint: "Powered by Nginx web server." } },
  { re: /apache/i, match: { name: "Apache", category: "hosting", hint: "Powered by Apache HTTP Server." } },
  { re: /litespeed/i, match: { name: "LiteSpeed", category: "hosting", hint: "Powered by LiteSpeed (common on shared hosting)." } },
];

export function detectFromNs(ns: string[]): ProviderMatch | null {
  const joined = ns.join(" ").toLowerCase();
  for (const { re, match } of NS_PATTERNS) if (re.test(joined)) return match;
  return null;
}

export function detectFromMx(mxHosts: string[]): ProviderMatch | null {
  const joined = mxHosts.join(" ").toLowerCase();
  for (const { re, match } of MX_PATTERNS) if (re.test(joined)) return match;
  if (mxHosts[0]) {
    const fallback = mxHosts[0].split(".").slice(-2).join(".");
    return { name: fallback, category: "email", hint: "Custom or self-hosted mail server." };
  }
  return null;
}

export function detectFromHeaders(
  server: string | null | undefined,
  poweredBy: string | null | undefined,
): ProviderMatch | null {
  const joined = `${server ?? ""} ${poweredBy ?? ""}`.toLowerCase();
  if (!joined.trim()) return null;
  for (const { re, match } of HEADER_PATTERNS) if (re.test(joined)) return match;
  return null;
}
