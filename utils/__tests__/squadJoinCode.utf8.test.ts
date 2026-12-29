import { describe, expect, it } from 'vitest';
import { encodeSquadJoinCode, parseSquadJoinCode } from '../squadJoinCode';

describe('squad codes', () => {
  it('carry any language', () => {
    const code = encodeSquadJoinCode({ id: 's1', name: '東京 trip 🗼', destination: 'São Paulo', members: [] });
    expect(parseSquadJoinCode(code)).toMatchObject({ squadId: 's1', name: '東京 trip 🗼', destination: 'São Paulo' });
  });

  it('still read codes made by earlier versions', () => {
    expect(parseSquadJoinCode(btoa(JSON.stringify({ name: 'Café crawl', destination: 'Paris' })))?.name).toBe('Café crawl');
  });
});
