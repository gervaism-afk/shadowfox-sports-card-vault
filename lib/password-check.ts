// Pwned Passwords range lookup. SHA-1 is the service's lookup format only.
// Check once on submission, never while typing or during normal login.
export async function newPasswordProblem(password: string): Promise<string | null> {
  if (password.length < 12) return "Use at least 12 characters.";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("").toUpperCase();
    const response = await fetch("https://api.pwnedpasswords.com/range/" + digest.slice(0,5), {
      headers: { "Add-Padding": "true" }, credentials: "omit", referrerPolicy: "no-referrer",
      cache: "no-store", redirect: "error", signal: controller.signal,
    });
    if (response.status !== 200) throw new Error();
    const rows = (await response.text()).trim().split(/\r?\n/);
    // Padded responses contain at least 800 rows. Zero counts are decoys.
    if (rows.length < 800) throw new Error();
    const suffix = digest.slice(5);
    let hasRecords = false;
    for (const row of rows) {
      if (!/^[A-F0-9]{35}:\d+$/i.test(row)) throw new Error();
      if (Number(row.slice(36)) === 0) continue;
      hasRecords = true;
      if (row.slice(0,35).toUpperCase() === suffix)
        return "This password has appeared in a data breach. Choose a different, unique password.";
    }
    if (!hasRecords) throw new Error();
    return null;
  } catch {
    return "We couldn’t check this password for leaks. Check your connection and try again. No password was saved.";
  } finally {
    clearTimeout(timeout);
  }
}
