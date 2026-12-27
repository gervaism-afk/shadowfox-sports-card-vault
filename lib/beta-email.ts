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
export function invitationText(tester:string,code:string,expires:string) {
  return [
    "Hi "+tester+",",
    "You're invited to try ShadowFox Card Vault. Track your cards, scan new finds and follow your Tim Horton Collections.",
    "Open this private link to create your account. Your invitation code will already be filled in.",
    "https://www.shadowfoxcards.ca/login#invite="+code,
    "If the code is missing, enter "+code+" on the Create Account screen.",
    "This link works once and expires on "+new Date(expires).toUTCString()+". Please keep it private.",
    "Once you're signed in, choose Feedback & bugs from your account menu to tell us how it's going.",
    "Thanks for testing!\nShadowFox Sports Cards"
  ].join("\n\n");
}
