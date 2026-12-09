// Tests the server-side security rules (firestore.rules) on the Firestore emulator.
// Run with: npm run test:rules
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, writeBatch, serverTimestamp, increment, Timestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-escaperoom',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 }
});
const pw = { firebase: { sign_in_provider: 'password' } }, an = { firebase: { sign_in_provider: 'anonymous' } };
const A1 = env.authenticatedContext('a1', pw).firestore();
const A2 = env.authenticatedContext('a2', pw).firestore();
const NOTADMIN = env.authenticatedContext('x9', pw).firestore();
const P1 = env.authenticatedContext('p1', an).firestore();
const ANONADMIN = env.authenticatedContext('a3', an).firestore(); // listed as admin but anonymous: must not count
const NOBODY = env.unauthenticatedContext().firestore();

let n = 0;
const t = async (name, p) => { await p; n++; console.log('  ✓ ' + name); };

await env.clearFirestore();
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  for (const id of ['a1', 'a2', 'a3']) await setDoc(doc(d, 'admins', id), { name: id });
  // a game whose time is already over
  await setDoc(doc(d, 'games', 'old'), { name: 'Old', durMin: 10, status: 'running', hostUid: 'a1', startAt: Timestamp.fromMillis(Date.now() - 20 * 60000) });
  await setDoc(doc(d, 'games', 'old', 'groups', 'g1'), { name: 'G', adminUid: 'a1', adminName: 'A', bot: false, done: {}, stage: 0, atPlace: false, finished: false });
  await setDoc(doc(d, 'games', 'old', 'private', 'g1'), { code: 'FR-OLD1', done: {}, wo: {}, arrived: {}, points: 0, finishedAt: null });
});

const pubInit = (uid, bot = false) => ({ name: 'Team', adminUid: uid, adminName: 'Ann', bot, done: {}, stage: 0, atPlace: false, finished: false, createdAt: serverTimestamp() });
const privInit = code => ({ code, done: {}, wo: {}, arrived: {}, points: 0, finishedAt: null });
const newGame = { name: 'Test', durMin: 30, status: 'lobby', hostUid: 'a1', startAt: null, createdAt: serverTimestamp() };
const addGroup = (db, uid, gid, code) => { const b = writeBatch(db); b.set(doc(db, 'games/G/groups', gid), pubInit(uid)); b.set(doc(db, 'games/G/private', gid), privInit(code)); b.set(doc(db, 'codes', code), { gameId: 'G', groupId: gid }); return b.commit(); };

await t('nobody signed in cannot read games', assertFails(getDoc(doc(NOBODY, 'games', 'old'))));
await t('admin reads only own admin record', Promise.all([assertSucceeds(getDoc(doc(A1, 'admins', 'a1'))), assertFails(getDoc(doc(A1, 'admins', 'a2')))]));
await t('nobody can write the admins list', assertFails(setDoc(doc(A1, 'admins', 'x9'), { name: 'me' })));
await t('non-admin cannot create a game', assertFails(setDoc(doc(NOTADMIN, 'games', 'G'), { ...newGame, hostUid: 'x9' })));
await t('anonymous user cannot be admin', assertFails(setDoc(doc(ANONADMIN, 'games', 'G'), { ...newGame, hostUid: 'a3' })));
await t('admin creates a game', assertSucceeds(setDoc(doc(A1, 'games', 'G'), newGame)));
await t('admin 1 adds group + code', assertSucceeds(addGroup(A1, 'a1', 'g1', 'FR-AAAA')));
await t('admin 2 adds group + code', assertSucceeds(addGroup(A2, 'a2', 'g2', 'FR-BBBB')));
await t('code cannot be stolen / overwritten', assertFails(setDoc(doc(A2, 'codes', 'FR-AAAA'), { gameId: 'G', groupId: 'g2' })));
await t('only host can add bot groups', assertFails(setDoc(doc(A2, 'games/G/groups', 'b9'), pubInit('a2', true))));
await t('players cannot list codes', assertFails(getDocs(collection(P1, 'codes'))));
await t('player joins with a wrong code: refused', assertFails(setDoc(doc(P1, 'games/G/groups/g1/members', 'p1'), { name: 'Pia', code: 'FR-BBBB', role: 'member', joinedAt: serverTimestamp() })));
await t('player joins with the right code', assertSucceeds(setDoc(doc(P1, 'games/G/groups/g1/members', 'p1'), { name: 'Pia', code: 'FR-AAAA', role: 'member', joinedAt: serverTimestamp() })));
await t('player cannot add someone else', assertFails(setDoc(doc(P1, 'games/G/groups/g1/members', 'zz'), { name: 'Fake', code: 'FR-AAAA', role: 'member', joinedAt: serverTimestamp() })));
await t('admin of another group cannot remove a player', assertFails(deleteDoc(doc(A2, 'games/G/groups/g1/members', 'p1'))));
await t('players cannot read scores (private)', assertFails(getDocs(collection(P1, 'games/G/private'))));
await t('admins can read scores', assertSucceeds(getDocs(collection(A2, 'games/G/private'))));
await t('no progress before the game starts', assertFails(updateDoc(doc(A1, 'games/G/private', 'g1'), { points: increment(100) })));
await t('only host starts the game', assertFails(updateDoc(doc(A2, 'games', 'G'), { status: 'running', startAt: serverTimestamp() })));
await t('start time must be server time', assertFails(updateDoc(doc(A1, 'games', 'G'), { status: 'running', startAt: Timestamp.fromMillis(Date.now() + 3600e3) })));
await t('host starts the game with server time', assertSucceeds(updateDoc(doc(A1, 'games', 'G'), { status: 'running', startAt: serverTimestamp() })));
await t('admin cannot change the duration', assertFails(updateDoc(doc(A1, 'games', 'G'), { durMin: 240 })));
await t('admin scores +100 for own group', assertSucceeds(updateDoc(doc(A1, 'games/G/private', 'g1'), { 'done.castel': { w: 0, pts: 100 }, points: increment(100) })));
await t('more than +100 at once refused', assertFails(updateDoc(doc(A1, 'games/G/private', 'g1'), { points: increment(500) })));
await t('points cannot go down', assertFails(updateDoc(doc(A1, 'games/G/private', 'g1'), { points: 0 })));
await t('admin cannot touch another group', assertFails(updateDoc(doc(A2, 'games/G/private', 'g1'), { points: increment(25) })));
await t('player cannot change progress', assertFails(updateDoc(doc(P1, 'games/G/groups', 'g1'), { stage: 1 })));
await t('admin updates public progress', assertSucceeds(updateDoc(doc(A1, 'games/G/groups', 'g1'), { 'done.castel': true, stage: 1 })));
await t('cannot skip stages', assertFails(updateDoc(doc(A1, 'games/G/groups', 'g1'), { stage: 4 })));
await t('non-host cannot end early', assertFails(updateDoc(doc(A2, 'games', 'G'), { status: 'ended' })));
await t('no points after time is over (server clock)', assertFails(updateDoc(doc(A1, 'games/old/private', 'g1'), { points: increment(100) })));
await t('any admin can close a game whose time is over', assertSucceeds(updateDoc(doc(A2, 'games', 'old'), { status: 'ended' })));
await t('host ends the game', assertSucceeds(updateDoc(doc(A1, 'games', 'G'), { status: 'ended' })));
await t('nobody joins an ended game', assertFails(setDoc(doc(env.authenticatedContext('p2', an).firestore(), 'games/G/groups/g2/members', 'p2'), { name: 'Late', code: 'FR-BBBB', role: 'member', joinedAt: serverTimestamp() })));

await env.cleanup();
console.log(`\nAll ${n} rule tests passed.`);
