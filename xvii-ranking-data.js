import {getApp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import {getFirestore, doc, getDocFromServer, onSnapshot, writeBatch, increment, serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import {rankingPoints} from './xvii-ranking-model.js?v=20261204b';

export function createXviiRankingData(who, uid) {
  const app = getApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  const ballot = doc(db, 'xviiRankingBallots', who);
  const total = doc(db, 'xviiRanking', 'main');

  function checkSession() {
    if (auth.currentUser?.uid !== uid || auth.currentUser.email !== who + '@congresso.app') {
      throw new Error('Sua conta mudou. Reabra o ranking.');
    }
  }

  async function hasVoted() {
    checkSession();
    return (await getDocFromServer(ballot)).exists();
  }

  return {
    hasVoted,
    async vote(order) {
      checkSession();
      if (!navigator.onLine) throw new Error('Conecte-se à internet para enviar.');
      const points = rankingPoints(order);
      const batch = writeBatch(db);
      batch.set(ballot, {order:[...order], createdAt:serverTimestamp()});
      batch.set(total, {
        voters:increment(1),
        sums:Object.fromEntries(Object.entries(points).map(([id, value]) => [id, increment(value)])),
      }, {merge:true});
      try {
        await batch.commit();
      } catch (error) {
        if (!await hasVoted().catch(() => false)) throw error;
      }
    },
    watchResults(onValue, onError) {
      checkSession();
      return onSnapshot(total, {includeMetadataChanges:true}, snapshot => {
        if (snapshot.exists() && !snapshot.metadata.hasPendingWrites) {
          onValue(snapshot.data(), snapshot.metadata.fromCache);
        }
      }, onError);
    },
  };
}
