export const invitationSubject = "You're invited to the ShadowFox Card Vault beta";

export function validAddress(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 &&
    /^[a-z0-9_+'%-]+(?:\.[a-z0-9_+'%-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value);
}
export function validInvitation(input: any) {
  return typeof input?.tester === "string" && /^[\p{L}\p{M} .’'-]{1,80}$/u.test(input.tester) &&
    /\p{L}/u.test(input.tester) && validAddress(input.email) &&
    typeof input.code === "string" && /^[a-f0-9]{32}$/.test(input.code);
}
const vaultUrl = "https://www.shadowfoxcards.ca";
const intro = "Scan your cards, track your sets and see what’s missing from your Tim Horton Collections.";
const feedback = "Have an idea or spot a bug? Choose Feedback & bugs in your account menu to tell us.";
function invitationUrl(code:string) {
  return vaultUrl + "/login#invite=" + encodeURIComponent(code);
}

function expiry(expires:string) {
  return new Date(expires).toLocaleString("en-CA", {
    month:"short", day:"numeric", year:"numeric", hour:"numeric", minute:"2-digit", timeZone:"UTC"
  }) + " UTC";
}

function escapeHtml(value:string) {
  return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#39;");
}

export function invitationText(tester:string,code:string,expires:string) {
  return [
    "Hi "+tester+",",
    "You’re invited to the ShadowFox Card Vault private beta. "+intro,
    "Join the Beta — "+invitationUrl(code),
    "Your invitation code is filled in automatically. This private link works once and expires "+expiry(expires)+".",
    feedback,
    "ShadowFox Sports Cards"
  ].join("\n\n");
}

// Keep the HTML self-contained and use inline styles for email clients.
export function invitationHtml(tester:string,code:string,expires:string) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(invitationSubject)}</title>
<style>
@media only screen and (max-width:480px) {
  .outer {padding:8px !important}
  .copy {padding:26px 20px !important}
  .headline {font-size:27px !important;line-height:32px !important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#eef1f6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">Your personal invitation to try Card Vault is inside. Your code is already filled in.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef1f6">
<tr><td align="center" class="outer" style="padding:32px 14px">
<!--[if mso]><table role="presentation" width="560" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:560px;border-radius:18px;overflow:hidden;font-family:Arial,Helvetica,sans-serif">
<tr><td align="center" bgcolor="#09152d" style="padding:22px 12px;border-bottom:4px solid #ff661f">
<img src="${vaultUrl}/icons/shadowfox-192.png" width="112" height="112" alt="ShadowFox Sports Cards" style="display:block;border:0;color:#ffffff;font-size:14px">
</td></tr>
<tr><td class="copy" style="padding:34px 40px 28px;color:#35435a;font-size:16px;line-height:25px;overflow-wrap:anywhere">
<div style="font-size:12px;line-height:18px;font-weight:bold;letter-spacing:2px;color:#ac3c00">PRIVATE BETA INVITATION</div>
<h1 class="headline" style="margin:7px 0 22px;color:#09152d;font-size:32px;line-height:38px;letter-spacing:-1px">Welcome to Card Vault</h1>
<p style="margin:0 0 12px">Hi ${escapeHtml(tester)},</p>
<p style="margin:0 0 24px">We’d love to have you try Card Vault before the public launch. ${intro}</p>
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
<tr><td align="center" bgcolor="#ff762e" style="border-radius:9px;mso-padding-alt:16px 22px">
<a href="${escapeHtml(invitationUrl(code))}" style="display:block;padding:16px 22px;color:#081329;font-size:18px;line-height:22px;font-weight:bold;text-decoration:none;border-radius:9px">Join the Beta</a>
</td></tr></table>
<p style="margin:12px 0 24px;text-align:center;color:#526178;font-size:14px;line-height:21px">Your code is already filled in. Just create your account.</p>
<div style="border-top:1px solid #dce2eb;padding-top:20px;font-size:14px;line-height:21px">
<strong style="color:#09152d">This invitation is yours alone.</strong><br>
It works once and expires ${escapeHtml(expiry(expires))}.
</div>
<p style="margin:14px 0 0;font-size:14px;line-height:21px">${escapeHtml(feedback)}</p>
</td></tr>
<tr><td align="center" bgcolor="#09152d" style="padding:18px;color:#e1e7f1;font-size:13px;line-height:19px;font-weight:bold;letter-spacing:.4px">ShadowFox Sports Cards</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}
