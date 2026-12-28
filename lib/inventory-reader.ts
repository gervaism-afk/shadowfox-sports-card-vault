type Snapshot = { revision: string | null; entries: Record<string,number> };

// One reader per account channel. Never persist or share cached cards across sessions.
export function inventoryReader(readRevision:()=>Promise<string|null>, readFull:()=>Promise<Snapshot>) {
  let cached: Snapshot | undefined;
  return async () => {
    const previous = cached;
    if (previous) {
      const revision = await readRevision();
      if (revision === previous.revision) return previous;
      if (revision === null) return cached = {revision:null, entries:{}};
    }
    return cached = await readFull();
  };
}
