import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  addDoc, arrayRemove, collection, deleteDoc, doc, getDoc, getDocs, increment, orderBy, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const guest = () => env.unauthenticatedContext().firestore();
const seed = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), path), data));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-wanderlog-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
beforeEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

describe('travel records', () => {
  it('belong to their owner', async () => {
    await assertSucceeds(setDoc(doc(as('ana'), 'users/ana'), { locations: [] }));
    await assertFails(getDoc(doc(as('ben'), 'users/ana')));
    await assertFails(setDoc(doc(as('ben'), 'users/ana'), { locations: [] }));
    await assertFails(getDoc(doc(guest(), 'users/ana')));
  });

  it('are open to friends only after the owner opts in', async () => {
    await seed('users/ana', { locations: [] });
    await seed('users/ana/friends/ben', { friendId: 'ben' });
    await assertFails(getDoc(doc(as('ben'), 'users/ana')));
    await seed('users/ana/settings/publicProfile', { shareStats: true });
    await assertSucceeds(getDoc(doc(as('ben'), 'users/ana')));
    await assertFails(getDoc(doc(as('cy'), 'users/ana')));
  });
});

describe('friends', () => {
  const request = { fromUserId: 'ana', toUserId: 'ben', status: 'pending' };

  it('cannot be added to someone else without a request', async () => {
    await assertFails(setDoc(doc(as('ben'), 'users/ana/friends/ben'), { friendId: 'ben' }));
    await assertFails(setDoc(doc(as('ben'), 'friendRequests/ana_ben'), request));
  });

  it('can be requested, accepted and removed', async () => {
    const ana = as('ana');
    const ben = as('ben');
    await assertSucceeds(getDoc(doc(ana, 'friendRequests/ana_ben')));
    await assertSucceeds(setDoc(doc(ana, 'friendRequests/ana_ben'), request));
    await assertFails(getDoc(doc(as('cy'), 'friendRequests/ana_ben')));
    await assertSucceeds(getDocs(query(collection(ben, 'friendRequests'), where('toUserId', '==', 'ben'), where('status', '==', 'pending'))));

    const accept = writeBatch(ben);
    accept.set(doc(ben, 'users/ben/friends/ana'), { friendId: 'ana' });
    accept.set(doc(ben, 'users/ana/friends/ben'), { friendId: 'ben' });
    accept.delete(doc(ben, 'friendRequests/ana_ben'));
    await assertSucceeds(accept.commit());
    await assertSucceeds(deleteDoc(doc(ben, 'users/ana/friends/ben')));
  });

  it('see each other\'s activity', async () => {
    await seed('users/ana/friends/ben', { friendId: 'ben' });
    await seed('socialActivities/one', { actorId: 'ana', createdAt: '2026-01-01' });
    const feed = (uid: string) =>
      getDocs(query(collection(as(uid), 'socialActivities'), where('actorId', 'in', ['ana']), orderBy('createdAt', 'desc')));
    await assertSucceeds(feed('ben'));
    await assertFails(feed('cy'));
  });
});

describe('shared trips', () => {
  it('follow their audience', async () => {
    await seed('sharedTrips/public', { ownerId: 'ana', shareScope: 'public' });
    await seed('sharedTrips/friends', { ownerId: 'ana', shareScope: 'friends' });
    await seed('sharedTrips/private', { ownerId: 'ana', shareScope: 'private' });
    await seed('users/ana/friends/ben', { friendId: 'ben' });
    await assertSucceeds(getDoc(doc(guest(), 'sharedTrips/public')));
    await assertSucceeds(getDoc(doc(as('ben'), 'sharedTrips/friends')));
    await assertFails(getDoc(doc(as('cy'), 'sharedTrips/friends')));
    await assertFails(getDoc(doc(as('ben'), 'sharedTrips/private')));
  });

  it('cannot be created in another name, and others can only step the counters', async () => {
    await assertFails(addDoc(collection(as('ben'), 'sharedTrips'), { ownerId: 'ana', shareScope: 'public' }));
    await seed('sharedTrips/t', { ownerId: 'ana', shareScope: 'public', name: 'Lisbon', likeCount: 0, commentCount: 0 });
    const trip = doc(as('ben'), 'sharedTrips/t');
    await assertSucceeds(updateDoc(trip, { likeCount: increment(1) }));
    await assertFails(updateDoc(trip, { likeCount: increment(50) }));
    await assertFails(updateDoc(trip, { name: 'Changed' }));
  });
});

describe('squads', () => {
  const squad = { ownerId: 'ana', memberIds: ['ana'], name: 'Lisbon', joinCode: 'code' };

  it('can be created after checking that they do not exist', async () => {
    await assertSucceeds(getDoc(doc(as('ana'), 'squadTrips/s')));
    await assertSucceeds(setDoc(doc(as('ana'), 'squadTrips/s'), squad));
  });

  it('can be joined and left, but not browsed or taken over', async () => {
    await seed('squadTrips/s', squad);
    const ben = as('ben');
    await assertFails(getDocs(collection(ben, 'squadTrips')));
    await assertFails(updateDoc(doc(ben, 'squadTrips/s'), { memberIds: ['ben'] }));
    await assertFails(updateDoc(doc(ben, 'squadTrips/s'), { name: 'Mine' }));
    await assertSucceeds(updateDoc(doc(ben, 'squadTrips/s'), { memberIds: ['ana', 'ben'] }));
    await assertSucceeds(getDocs(query(collection(ben, 'squadTrips'), where('memberIds', 'array-contains', 'ben'))));
    await assertSucceeds(addDoc(collection(ben, 'squadTrips/s/chat'), { userId: 'ben', text: 'Hi' }));
    await assertSucceeds(updateDoc(doc(ben, 'squadTrips/s'), { memberIds: arrayRemove('ben') }));
    await assertFails(getDocs(collection(ben, 'squadTrips/s/chat')));
  });

  it('let the owner clear the chat when deleting', async () => {
    await seed('squadTrips/s', { ...squad, memberIds: ['ana', 'ben'] });
    await seed('squadTrips/s/chat/m', { userId: 'ben', text: 'Hi' });
    await assertFails(deleteDoc(doc(as('ben'), 'squadTrips/s')));
    await assertSucceeds(deleteDoc(doc(as('ana'), 'squadTrips/s/chat/m')));
    await assertSucceeds(deleteDoc(doc(as('ana'), 'squadTrips/s')));
  });
});

describe('shared lists', () => {
  it('open to the people on them', async () => {
    await seed('sharedLists/l', { ownerId: 'ana', sharedWith: ['ben'] });
    await assertSucceeds(getDocs(query(collection(as('ben'), 'sharedLists'), where('sharedWith', 'array-contains', 'ben'))));
    await assertSucceeds(setDoc(doc(as('ben'), 'sharedLists/l/items/i'), { name: 'Rome' }));
    await assertFails(getDoc(doc(as('cy'), 'sharedLists/l')));
  });
});
