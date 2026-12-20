/**
 * MERITMUN Gavel emails: the dais portal's own mail, in the portal's look
 * (deep greens, cream, Plus Jakarta Sans, pill buttons) rather than the
 * public site's. Sent from "MERITMUN Gavel" on the same verified domain.
 *
 * Table based with inline styles so it holds up in Gmail, Outlook and Apple
 * Mail. Every caller value is escaped here.
 */

import { conference } from "@/content/site";
import { escapeHtml, getFromAddress, sendMail, SITE_URL, type SendResult } from "@/lib/email/send";
import { DAIS_ROLE_LABELS, type DaisRole } from "@/lib/dais/types";

const G = {
  page: "#082414",
  card: "#0E2D1A",
  console: "#051A0E",
  line: "#2C4F38",
  fg: "#F2F5E8",
  muted: "#B9CBB8",
  primary: "#ECF2D5",
  onPrimary: "#092513",
  chip: "#1E3B24",
  chipFg: "#D5E7D4",
} as const;

const FONT = "'Plus Jakarta Sans', Helvetica, Arial, sans-serif";
const MONO = "'Source Code Pro', ui-monospace, Menlo, Consolas, monospace";

/** "MERITMUN Gavel <noreply@…>": same mailbox as the site's mail, the portal's name. */
function gavelFrom(): string {
  const override = process.env.EMAIL_FROM_GAVEL?.trim();
  if (override) return override;
  const from = getFromAddress();
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  return `MERITMUN Gavel <${address}>`;
}

export function daisLoginUrl(): string {
  return `${SITE_URL}/dais/login`;
}

function label(text: string, color: string = G.muted): string {
  return `<p style="margin:0 0 10px 0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:${color};">${escapeHtml(text)}</p>`;
}

function chip(text: string): string {
  return `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;background-color:${G.chip};font-family:${FONT};font-size:12px;line-height:16px;font-weight:600;color:${G.chipFg};">${escapeHtml(text)}</span>`;
}

function credentialRow(name: string, valueHtml: string, first: boolean): string {
  const border = first ? "" : `border-top:1px solid ${G.line};`;
  return (
    `<tr>` +
    `<td class="gv-k" valign="middle" style="padding:14px 20px;${border}font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${G.muted};width:34%;">${escapeHtml(name)}</td>` +
    `<td class="gv-v" valign="middle" style="padding:14px 20px;${border}font-family:${FONT};font-size:15px;line-height:22px;font-weight:600;color:${G.fg};overflow-wrap:anywhere;">${valueHtml}</td>` +
    `</tr>`
  );
}

function pillButton(href: string, text: string): string {
  const url = escapeHtml(href);
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:28px 0 12px 0;"><tr>` +
    `<td align="center" bgcolor="${G.primary}" style="border-radius:999px;background-color:${G.primary};">` +
    `<a href="${url}" target="_blank" rel="noopener" style="display:block;padding:16px 28px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${G.onPrimary};text-decoration:none;border-radius:999px;">${escapeHtml(text)} &rarr;</a>` +
    `</td></tr></table>`
  );
}

function note(text: string): string {
  return (
    `<tr><td valign="top" width="18" style="padding:0 10px 10px 0;font-family:${FONT};font-size:14px;line-height:22px;color:${G.primary};">&bull;</td>` +
    `<td valign="top" style="padding:0 0 10px 0;font-family:${FONT};font-size:14px;line-height:22px;color:${G.muted};">${text}</td></tr>`
  );
}

export type DaisAccessEmail = {
  to: string;
  name: string;
  committeeName: string;
  committeeAbbr: string;
  position: DaisRole;
  password: string;
  /** A new password for an existing account, rather than a first welcome. */
  isReset: boolean;
  relatedId?: string;
};

function render(input: DaisAccessEmail): { subject: string; html: string; text: string } {
  const firstName = input.name.trim().split(/\s+/)[0] || input.name;
  const role = DAIS_ROLE_LABELS[input.position];
  const loginUrl = daisLoginUrl();
  const dates = conference.datesLabel.replace(" and ", " & ");

  const subject = input.isReset
    ? `Your new MERITMUN Gavel password · ${input.committeeAbbr}`
    : `Your MERITMUN Gavel dais account · ${input.committeeAbbr}`;
  const heading = input.isReset
    ? `A new password, ${firstName}`
    : `Welcome to the dais, ${firstName}`;
  const intro = input.isReset
    ? `The Secretariat has issued you a new password for MERITMUN Gavel. Your old one no longer works.`
    : `The Secretariat has set up your MERITMUN Gavel account. You will run ${input.committeeName} as ${role} from the dais portal: roll call, speakers’ lists, motions and voting.`;
  const preheader = input.isReset
    ? `Your new MERITMUN Gavel password for ${input.committeeAbbr}.`
    : `Your dais account for ${input.committeeAbbr} is ready. Your sign-in details are inside.`;

  const html =
    `<!DOCTYPE html>` +
    `<html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head>` +
    `<meta charset="utf-8" />` +
    `<meta name="viewport" content="width=device-width, initial-scale=1" />` +
    `<meta name="x-apple-disable-message-reformatting" />` +
    `<meta name="color-scheme" content="dark" />` +
    `<meta name="supported-color-schemes" content="dark" />` +
    `<title>${escapeHtml(subject)}</title>` +
    `<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600;700&amp;family=Source+Code+Pro:wght@500&amp;display=swap" rel="stylesheet" />` +
    `<style>body{margin:0;padding:0;}a{color:${G.primary};}` +
    `@media only screen and (max-width:620px){.gv-pad{padding-left:20px !important;padding-right:20px !important;}.gv-h1{font-size:28px !important;line-height:34px !important;}.gv-k,.gv-v{display:block !important;width:auto !important;}.gv-k{padding-bottom:4px !important;}.gv-v{padding-top:0 !important;border-top:0 !important;}}</style>` +
    `</head>` +
    `<body style="margin:0;padding:0;background-color:${G.page};">` +
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${G.page};opacity:0;">${escapeHtml(preheader)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${G.page}" style="background-color:${G.page};">` +
    `<tr><td align="center" style="padding:32px 12px;">` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">` +
    // Wordmark row
    `<tr><td style="padding:0 4px 18px 4px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td style="font-family:${FONT};font-size:22px;line-height:28px;color:${G.primary};letter-spacing:-0.2px;"><span style="font-weight:700;">MERITMUN</span><span style="font-weight:300;">Gavel</span></td>` +
    `<td align="right" style="font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:${G.muted};">Dais Portal</td>` +
    `</tr></table></td></tr>` +
    // Main card
    `<tr><td bgcolor="${G.card}" style="background-color:${G.card};border:1px solid ${G.line};border-radius:16px;padding:12px;">` +
    // Console panel with the stepped notch in its top-right corner
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${G.console}" style="background-color:${G.console};border:1px solid ${G.line};border-radius:16px;">` +
    `<tr><td class="gv-pad" style="padding:30px 32px 30px 32px;">` +
    label("MERITMUN III · Dais Console") +
    `<h1 class="gv-h1" style="margin:0 0 16px 0;font-family:${FONT};font-size:34px;line-height:40px;font-weight:600;letter-spacing:-0.8px;color:${G.primary};">${escapeHtml(heading)}</h1>` +
    `<p style="margin:0 0 20px 0;font-family:${FONT};font-size:16px;line-height:25px;color:${G.fg};">${escapeHtml(intro)}</p>` +
    chip(input.committeeAbbr) +
    chip(role) +
    `</td>` +
    `<td width="56" valign="top" style="width:56px;padding:0;"><div style="width:56px;height:40px;background-color:${G.card};border-bottom-left-radius:16px;"></div></td>` +
    `</tr></table>` +
    // Credentials
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="gv-pad" style="padding:28px 20px 8px 20px;">` +
    label("Your sign-in details") +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${G.line};border-radius:12px;border-collapse:separate;">` +
    credentialRow("Committee", escapeHtml(input.committeeName), true) +
    credentialRow("Your role", escapeHtml(role), false) +
    credentialRow("Email", escapeHtml(input.to), false) +
    credentialRow(
      "Password",
      `<span style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:${G.console};border:1px solid ${G.line};font-family:${MONO};font-size:17px;line-height:22px;font-weight:500;letter-spacing:1.5px;white-space:nowrap;color:${G.primary};">${escapeHtml(input.password)}</span>`,
      false,
    ) +
    `</table>` +
    pillButton(loginUrl, "Sign in to MERITMUN Gavel") +
    `<p style="margin:0 0 24px 0;text-align:center;font-family:${FONT};font-size:12px;line-height:18px;color:${G.muted};">Or open <a href="${escapeHtml(loginUrl)}" target="_blank" rel="noopener" style="color:${G.primary};text-decoration:underline;">${escapeHtml(loginUrl.replace(/^https?:\/\//, ""))}</a></p>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${G.line};"><tr><td style="padding-top:20px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">` +
    note("Keep this password to yourself. Your ACD and CD each have their own account.") +
    note("Sign in before the first session so your committee is ready when the floor opens.") +
    note("Lost it? Ask the Secretariat to send you a new password.") +
    `</table></td></tr></table>` +
    `</td></tr></table>` +
    `</td></tr>` +
    // Footer
    `<tr><td style="padding:22px 4px 0 4px;">` +
    `<p style="margin:0 0 6px 0;font-family:${FONT};font-size:13px;line-height:20px;font-weight:600;color:${G.fg};">${escapeHtml(`${dates} · ${conference.city}`)}</p>` +
    `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${G.muted};">${escapeHtml(conference.venue)}</p>` +
    `<p style="margin:0;font-family:${FONT};font-size:11px;line-height:17px;color:${G.muted};">You are receiving this because the MERITMUN III Secretariat added you to a committee dais. MERITMUN Gavel is built by SystemSummit.</p>` +
    `</td></tr>` +
    `</table></td></tr></table>` +
    `</body></html>`;

  const text = [
    "MERITMUN Gavel · Dais Portal",
    "",
    heading,
    "",
    intro,
    "",
    "Your sign-in details",
    `Committee: ${input.committeeName}`,
    `Your role: ${role}`,
    `Email: ${input.to}`,
    `Password: ${input.password}`,
    "",
    `Sign in: ${loginUrl}`,
    "",
    "Keep this password to yourself. Lost it? Ask the Secretariat to send you a new one.",
    "",
    `MERITMUN III · ${dates} · ${conference.city}`,
  ].join("\n");

  return { subject, html, text };
}

export async function sendDaisAccessEmail(input: DaisAccessEmail): Promise<SendResult> {
  const { subject, html, text } = render(input);
  return sendMail({
    template: input.isReset ? "dais_password_reset" : "dais_welcome",
    from: gavelFrom(),
    to: input.to,
    subject,
    html,
    text,
    related: input.relatedId ? { type: "secretariat_member", id: input.relatedId } : undefined,
  });
}

/** For the admin preview: the welcome email exactly as it is sent. */
export function renderDaisAccessEmail(input: DaisAccessEmail): string {
  return render(input).html;
}
