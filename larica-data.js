import {getApp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import {getAuth, updatePassword} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import {getFirestore, collection, doc, getDocFromServer, getDocs, setDoc, updateDoc, addDoc, onSnapshot, query, orderBy, limit, startAfter, runTransaction, writeBatch, increment, serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import {validatePin} from './shared.js?v=20261122e';
import {clubScores, CLUB_IDS} from './larica-model.js?v=20261209a';
import {normalizePix} from './pix.js?v=20261107c';

export function laricaData(who, uid) {
  const app = getApp(), auth = getAuth(app), db = getFirestore(app);
  const group = (...segments) => ['larica', 'club', ...segments];
  const ref = (...segments) => doc(db, ...group(...segments));
  const list = (...segments) => collection(db, ...group(...segments));
  const records = snap => snap.docs.map(row => ({...row.data(), id:row.id}));
  function user() {
    const current = auth.currentUser;
    if (current?.uid !== uid || current.email !== who+'@congresso.app') throw Error('Sua sessão mudou.');
    return current;
  }
  function online() {
    user();
    if (!navigator.onLine) throw Error('Conecte-se à internet para salvar.');
  }
  function watch(target, onValue, onError) {
    user();
    return onSnapshot(target, value => {
      if (auth.currentUser?.uid === uid) onValue(value);
    }, onError);
  }
  const chatQuery = (...extra) => query(list('messages'), orderBy('createdAt','desc'), ...extra, limit(40));
  const ballot = ref('ballots', who), tally = ref('ranking', 'main');

  return {
    profiles(next, error) {
      return watch(list('photos'), snap => next(Object.fromEntries(records(snap).map(photo => [photo.id, photo.image]))), error);
    },
    ownPhoto(next, error) {
      return watch(ref('photos',who), snap => next(snap.data()?.image || ''), error);
    },
    canScores(next,error) {
      return watch(query(list('canScores'),orderBy('score','desc'),limit(CLUB_IDS.length)),snap=>next(records(snap)),error);
    },
    saveCanScore(score) {
      online();
      if(!Number.isInteger(score)||score<1||score>1000)throw Error('Pontuação inválida.');
      const record=ref('canScores',who);
      return runTransaction(db,async tx=>{
        const before=(await tx.get(record)).data()?.score||0;
        if(score<=before)return false;
        online();
        tx.set(record,{score,updatedAt:serverTimestamp()});
        return true;
      });
    },
    savePhoto(image) { online(); return setDoc(ref('photos',who), {image, updatedAt:serverTimestamp()}); },
    changePin(pin) { online(); validatePin(pin); return updatePassword(user(),pin); },
    agenda(next,error) {
      return watch(query(list('events'),orderBy('start')), snap => next(records(snap)), error);
    },
    saveEvent(values, previous) {
      online();
      if (!previous) return addDoc(list('events'), {...values, by:who, cancelled:false, updatedAt:serverTimestamp()});
      return runTransaction(db, async tx => {
        const event = ref('events',previous.id), last = (await tx.get(event)).data();
        if (!last || !last.updatedAt?.isEqual(previous.updatedAt)) throw Error('O evento mudou. Reabra para editar.');
        online();
        tx.update(event, {...values, updatedAt:serverTimestamp()});
      });
    },
    rsvps(id,next,error) { return watch(list('events',id,'rsvps'), snap=>next(records(snap)),error); },
    setRsvp(id,going) { online(); return setDoc(ref('events',id,'rsvps',who),{going,updatedAt:serverTimestamp()}); },
    map(id,next,error) { return watch(ref('events',id,'maps','floor'),snap=>next(snap.data()),error); },
    saveMap(id,image) { online(); return setDoc(ref('events',id,'maps','floor'),{image,updatedAt:serverTimestamp()}); },
    locations(id,next,error) { return watch(list('events',id,'locations'),snap=>next(records(snap)),error); },
    setLocation(id,status,point={x:0,y:0}) {
      online();
      return setDoc(ref('events',id,'locations',who),{status,...point,updatedAt:serverTimestamp()});
    },
    chat(next,error) {
      return watch(chatQuery(), snap=>next(records(snap),snap.docs.at(-1),snap.size===40),error);
    },
    async olderChat(cursor) {
      user();
      const result=await getDocs(chatQuery(startAfter(cursor)));
      return {messages:records(result),cursor:result.docs.at(-1),more:result.size===40};
    },
    ownedMessages(next,error) {
      return watch(list('chatReceipts',uid,'owned'),snap=>next(new Set(snap.docs.map(row=>row.id))),error);
    },
    say(text) {
      online();
      const post = doc(list('messages')), batch = writeBatch(db);
      batch.set(post,{text,createdAt:serverTimestamp(),struck:false});
      batch.set(ref('chatReceipts',uid,'owned',post.id),{owned:true});
      return batch.commit();
    },
    strike(id) { online(); return updateDoc(ref('messages',id),{struck:true}); },
    finances(name,next,error) { return watch(list(name),snap=>next(records(snap)),error); },
    saveExpense(values,previous) {
      online();
      if (!previous) return addDoc(list('expenses'),{...values,by:who,cancelled:false,updatedAt:serverTimestamp()});
      return runTransaction(db,async tx=>{
        const expense=ref('expenses',previous.id), current=(await tx.get(expense)).data();
        if (!current || !current.updatedAt?.isEqual(previous.updatedAt)) throw Error('O gasto mudou. Reabra para editar.');
        online();
        tx.update(expense,{...values,updatedAt:serverTimestamp()});
      });
    },
    addPayment(to,amountCents) {
      online();
      return addDoc(list('payments'),{from:who,to,amountCents,cancelled:false,updatedAt:serverTimestamp()});
    },
    cancelPayment(id) { online(); return updateDoc(ref('payments',id),{cancelled:true,updatedAt:serverTimestamp()}); },
    savePix(type,value) { online(); return setDoc(ref('pix',who),normalizePix(type,value)); },
    async ballot() { user(); return (await getDocFromServer(ballot)).data()?.order || null; },
    vote(order) {
      online();
      const scores=clubScores(order);
      return runTransaction(db,async tx=>{
        const before=(await tx.get(ballot)).data();
        online();
        if (before?.order.every((id,index)=>id===order[index])) return;
        tx.set(ballot,{order,scores,revision:(before?.revision||0)+1,updatedAt:serverTimestamp()});
        tx.set(tally,{
          voters:increment(before?0:1),
          sums:Object.fromEntries(CLUB_IDS.map(id=>[id,increment(scores[id]-(before?.scores[id]||0))])),
        },{merge:true});
      });
    },
    results(next,error) { return watch(tally,snap=>{if (snap.exists()) next(snap.data());},error); },
  };
}
