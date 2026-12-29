export const config = {
  runtime: 'nodejs',
};

import { isFcmConfigured, readPushToken, sendFcmNotification } from '../lib/fcm.js';

/** The wording lives here, so a signed-in caller cannot push text of their own to someone. */
const MESSAGES = {
  friend_request: (name: string) => `${name} sent you a friend request`,
  friend_accepted: (name: string) => `${name} accepted your friend request`,
};

interface NotifyBody {
  targetUserId?: string;
  type?: string;
  data?: { fromUserId?: string; fromUserName?: string };
}

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const apiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) return null;

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );

  if (!res.ok) return null;
  const data = (await res.json()) as { users?: { localId?: string }[] };
  return data.users?.[0]?.localId ?? null;
}

export async function POST(request: Request): Promise<Response> {
  if (!isFcmConfigured()) {
    return new Response(JSON.stringify({ error: 'Push notifications not configured on server.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const authHeader = request.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const callerUid = idToken ? await verifyFirebaseIdToken(idToken) : null;

  if (!callerUid) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const payload = (await request.json()) as NotifyBody;
    const { targetUserId, type, data } = payload;

    if (!targetUserId || !type || !Object.hasOwn(MESSAGES, type)) {
      return new Response(JSON.stringify({ error: 'targetUserId and a known type are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const deviceToken = await readPushToken(targetUserId);
    if (!deviceToken) {
      return new Response(JSON.stringify({ sent: false, reason: 'no_token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sent = await sendFcmNotification(
      deviceToken,
      'Wanderlog',
      MESSAGES[type as keyof typeof MESSAGES]((data?.fromUserName || 'A traveler').slice(0, 40)),
      { type, fromUserId: callerUid },
    );

    return new Response(JSON.stringify({ sent }), {
      status: sent ? 200 : 502,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    console.error('Push notification failed', error);
    return new Response(JSON.stringify({ error: 'The notification could not be sent.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
