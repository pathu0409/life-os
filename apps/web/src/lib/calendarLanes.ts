import { parseTimeToMinutes } from '@life-os/core';

/** Where a card sits among the cards it shares hours with: lane `index` of `count` side by side. */
export interface Lane {
  index: number;
  count: number;
}

interface Slot {
  id: string;
  startTime: string;
  endTime: string;
}

/**
 * Splits a day's cards into side-by-side lanes wherever their hours overlap.
 *
 * Overlaps are rare by design — the store refuses an hour clash — but a
 * session marked Nghỉ holds no hour, so a trip or a shift can legitimately sit
 * over it, and both must stay visible and clickable rather than one covering
 * the other. Cards that touch nothing keep the full width (`count` 1).
 *
 * Greedy interval partitioning: cards in start order each take the first lane
 * that is free by then; a run of mutually overlapping cards (a cluster) shares
 * its lane count so widths line up across the run.
 */
export function assignLanes(slots: Slot[]): Map<string, Lane> {
  const lanes = new Map<string, Lane>();
  const ordered = [...slots]
    .map((s) => ({ id: s.id, start: parseTimeToMinutes(s.startTime), end: parseTimeToMinutes(s.endTime) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let cluster: { id: string; index: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = () => {
    for (const member of cluster) lanes.set(member.id, { index: member.index, count: laneEnds.length });
    cluster = [];
    laneEnds = [];
  };

  for (const slot of ordered) {
    if (slot.start >= clusterEnd) closeCluster();
    let index = laneEnds.findIndex((end) => end <= slot.start);
    if (index === -1) {
      index = laneEnds.length;
      laneEnds.push(slot.end);
    } else {
      laneEnds[index] = slot.end;
    }
    cluster.push({ id: slot.id, index });
    clusterEnd = Math.max(clusterEnd, slot.end);
  }
  closeCluster();

  return lanes;
}
