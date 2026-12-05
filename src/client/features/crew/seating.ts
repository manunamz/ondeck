/**
 * Who sits where. Everyone keeps the seat they have; a newcomer takes the seat you clicked (if it's
 * free and real), else the first free one; seats of the departed are freed. Pure, so it's tested.
 */
export function assignSeats(seatOf: Map<string, number>, agents: readonly { id: string }[], seats: number, wanted: number | null): void {
  for (const id of [...seatOf.keys()]) if (!agents.some((a) => a.id === id)) seatOf.delete(id);
  const used = new Set(seatOf.values());
  for (const a of agents) {
    if (seatOf.has(a.id)) continue;
    let seat = wanted !== null && !used.has(wanted) && wanted >= 1 && wanted < seats ? wanted : 1;
    if (seat === 1) while (used.has(seat)) seat++;
    wanted = null;
    seatOf.set(a.id, seat); used.add(seat);
  }
}
