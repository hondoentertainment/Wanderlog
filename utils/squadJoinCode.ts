import { SquadTrip } from '../types';

export interface SquadJoinPayload {
  squadId: string;
  name: string;
  destination: string;
  members?: { name: string; style: string }[];
}

export function encodeSquadJoinCode(trip: Pick<SquadTrip, 'id' | 'name' | 'destination' | 'members'>): string {
  const payload: SquadJoinPayload = {
    squadId: trip.id,
    name: trip.name,
    destination: trip.destination,
    members: trip.members,
  };
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))));
}

export function parseSquadJoinCode(code: string): SquadJoinPayload | null {
  try {
    const raw = atob(code.trim());
    let json: string;
    try {
      json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
    } catch {
      json = raw; // Codes made before UTF-8 support held accented letters as single bytes.
    }
    const parsed = JSON.parse(json) as Partial<SquadJoinPayload>;
    if (!parsed.name || !parsed.destination) return null;
    return {
      squadId: parsed.squadId || '',
      name: parsed.name,
      destination: parsed.destination,
      members: parsed.members,
    };
  } catch {
    return null;
  }
}
