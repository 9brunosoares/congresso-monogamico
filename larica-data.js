import {getApp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import {getAuth, updatePassword} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import {getFirestore, collection, doc, getDocFromServer, getDocs, setDoc, updateDoc, addDoc, onSnapshot, query, where, orderBy, limit, startAfter, runTransaction, writeBatch, increment, serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import {validatePin} from './shared.js?v=20261122e';
import {clubScores, CLUB_IDS} from './larica-model.js?v=20261209a';
import {normalizePix} from './pix.js?v=20261107c';
import {quizDay,recordSuggestion,reserveSuggestion,suggestionDay} from './larica-quiz-queue.js?v=20261215a';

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
  function watch(target, onValue, onError, options={}) {
    user();
    return onSnapshot(target, options, value => {
      if (auth.currentUser?.uid === uid) onValue(value);
    }, onError);
  }
  const chatQuery = (kind,...extra) => query(kind==='polls'?list('votings','chat','polls'):list('messages'),
    orderBy('createdAt','desc'), ...extra, limit(40));
  const ballot = ref('ballots', who), tally = ref('ranking', 'main');

  return {
    member(id,next,error) {return watch(ref('memberInfo',id),snap=>next(snap.data()||{}),error);},
    memberPix(id,next,error) {return watch(ref('pix',id),snap=>next(snap.data()),error);},
    async myDraft(){user();return (await getDocFromServer(ref('memberDrafts',who))).data();},
    async saveMember(info,pix,hadDraft) {
      online();
      const batch=writeBatch(db);
      batch.set(ref('memberInfo',who),info);
      if(pix===null)batch.delete(ref('pix',who));
      else if(pix)batch.set(ref('pix',who),normalizePix(pix.type,pix.value));
      if(hadDraft)batch.delete(ref('memberDrafts',who));
      await batch.commit();
    },
    async confirmedEvents(id) {
      user();
      const events=records(await getDocs(query(list('events'),orderBy('start'))))
        .filter(e=>!e.tentative&&!e.cancelled&&(e.end||e.start)>=Date.now());
      const going=await Promise.all(events.map(e=>getDocFromServer(ref('events',e.id,'rsvps',id))));
      return events.filter((e,i)=>going[i].data()?.going);
    },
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
    saveEvent(values, previous, proposal) {
      online();
      if (proposal) {
        const batch=writeBatch(db), eventId='proposta-'+proposal;
        batch.set(ref('events',eventId),{...values,by:who,cancelled:false,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),proposal});
        batch.update(ref('votings','agenda','polls',proposal),{event:eventId});
        return batch.commit();
      }
      if (!previous) return addDoc(list('events'), {...values, by:who, cancelled:false, createdAt:serverTimestamp(), updatedAt:serverTimestamp()});
      return runTransaction(db, async tx => {
        const event = ref('events',previous.id), last = (await tx.get(event)).data();
        if (!last || !last.updatedAt?.isEqual(previous.updatedAt)) throw Error('O evento mudou. Reabra para editar.');
        online();
        tx.update(event, {...values, updatedAt:serverTimestamp()});
      });
    },
    myRsvp(id,next,error) {
      return watch(ref('events',id,'rsvps',who),snap=>next(snap.data()?.going===true),error);
    },
    rsvps(id,next,error,tentative) {
      return watch(list('events',id,tentative?'interests':'rsvps'),snap=>next(records(snap)),error);
    },
    setRsvp(id,going,stages,tentative) {
      online();
      return setDoc(ref('events',id,tentative?'interests':'rsvps',who),{going,...(stages?{stages}:{}),updatedAt:serverTimestamp()});
    },
    polls(scope,next,error) {
      const target=list('votings',scope,'polls');
      const source=scope==='agenda'?query(target,where('event','==','')):query(target,orderBy('createdAt','desc'),limit(20));
      return watch(source,snap=>next(records(snap).sort((a,b)=>(b.createdAt?.toMillis()||0)-(a.createdAt?.toMillis()||0))),error);
    },
    poll(scope,id,next,error) {
      return watch(ref('votings',scope,'polls',id),snap=>next(snap.data()),error);
    },
    pollReceipt(scope,id,next,error) {
      return watch(ref('votings',scope,'polls',id,'votes',uid),snap=>next(snap.data()?.choice??null),error);
    },
    createPoll(scope,question,choices) {
      online();
      return addDoc(list('votings',scope,'polls'),{
        question,choices,counts:{},total:0,by:scope==='agenda'?who:'',event:'',createdAt:serverTimestamp(),
      });
    },
    votePoll(scope,id,choice) {
      online();
      const batch=writeBatch(db);
      batch.set(ref('votings',scope,'polls',id,'votes',uid),{choice});
      batch.update(ref('votings',scope,'polls',id),{['counts.'+choice]:increment(1),total:increment(1)});
      return batch.commit();
    },
    async memories(cursor) {
      user();
      const pageSize=16;
      const constraints=[orderBy('createdAt','desc')];
      if(cursor)constraints.push(startAfter(cursor));
      const page=await getDocs(query(list('memories'),...constraints,limit(pageSize)));
      return {rows:records(page),cursor:page.size===pageSize?page.docs.at(-1):null};
    },
    async memoryPhoto(id) {
      user();
      return (await getDocFromServer(ref('memories',id,'photo','main'))).data()?.image;
    },
    async addMemory({title,caption,date,image}) {
      online();
      const entry=doc(list('memories'));
      const batch=writeBatch(db);
      batch.set(entry,{title,caption,date,by:who,createdAt:serverTimestamp()});
      batch.set(ref('memories',entry.id,'photo','main'),{image,updatedAt:serverTimestamp()});
      await batch.commit();
      return entry.id;
    },
    removeMemory(id) {
      online();
      const batch=writeBatch(db);
      batch.delete(ref('memories',id));
      batch.delete(ref('memories',id,'photo','main'));
      return batch.commit();
    },
    foundItems(next,error) {
      return watch(query(list('foundItems'),orderBy('createdAt','desc')),
        snap=>next(records(snap),!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites),
        error,{includeMetadataChanges:true});
    },
    foundItem(id,next,error) {
      return watch(ref('foundItems',id),snap=>next(snap.data()),error);
    },
    async foundPhoto(id) {
      user();
      return (await getDocFromServer(ref('foundItems',id,'photos','main'))).data()?.image;
    },
    registerFoundItem(title,place,note,image) {
      online();
      const item=doc(list('foundItems')),counter=ref('foundSettings','protocol');
      return runTransaction(db,async tx=>{
        const number=((await tx.get(counter)).data()?.number||0)+1;
        online();
        tx.set(counter,{number,item:item.id});
        tx.set(item,{number,title,place,note,by:who,claim:'',returned:false,hasPhoto:!!image,createdAt:serverTimestamp()});
        if(image)tx.set(ref('foundItems',item.id,'photos','main'),{image,updatedAt:serverTimestamp()});
      });
    },
    claimFoundItem(id,claim) {
      online();
      return updateDoc(ref('foundItems',id),{claim:claim?who:''});
    },
    returnFoundItem(id) {
      online();
      return updateDoc(ref('foundItems',id),{returned:true});
    },
    map(id,next,error) { return watch(ref('events',id,'maps','floor'),snap=>next(snap.data()),error); },
    saveMap(id,image) { online(); return setDoc(ref('events',id,'maps','floor'),{image,updatedAt:serverTimestamp()}); },
    locations(id,next,error) { return watch(list('events',id,'locations'),snap=>next(records(snap)),error); },
    async locationPhoto(id,person,updatedAt) {
      user();
      const photo=(await getDocFromServer(ref('events',id,'locationPhotos',person))).data();
      return photo?.updatedAt.isEqual(updatedAt)?photo.image:undefined;
    },
    setLocation(id,status,point={x:0,y:0},image) {
      online();
      const position=ref('events',id,'locations',who),data={status,...point,updatedAt:serverTimestamp()};
      if(!image)return setDoc(position,data);
      const batch=writeBatch(db);
      batch.set(position,{...data,hasPhoto:true});
      batch.set(ref('events',id,'locationPhotos',who),{image,updatedAt:serverTimestamp()});
      return batch.commit();
    },
    chat(kind,next,error) {
      return watch(chatQuery(kind), snap=>next(records(snap),snap.docs.at(-1),snap.size===40),error);
    },
    async olderChat(kind,cursor) {
      user();
      const result=await getDocs(chatQuery(kind,startAfter(cursor)));
      return {rows:records(result),cursor:result.docs.at(-1),more:result.size===40};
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
    async chatSummary() {
      user();
      return (await getDocFromServer(ref('chatStats','latest'))).data();
    },
    dailyRecord(id,next,error) {
      return watch(ref('dailyRecords',id),snap=>{
        if(snap.exists()||!snap.metadata.fromCache)next(snap.data()?.best??0);
      },error,{includeMetadataChanges:true});
    },
    dailyStreaks(next,error) {
      return watch(list('dailyStreaks'),snap=>next(records(snap)),error);
    },
    async dailyQuestion(day) {
      user();
      const [queue,progress]=await Promise.all([
        getDocFromServer(ref('dailyQuizQueue','main')),
        getDocFromServer(ref('dailyProgress',who)),
      ]);
      if(progress.data()?.day===day)return {answered:true};
      const slot=queue.data()?.slots[day];
      const question=slot===-1?ref('dailySuggestions',String(day)):ref('dailyQuestions',String(slot||day));
      return {question:(await getDocFromServer(question)).data(),answered:false};
    },
    suggestDailyQuestion(prompt,choices,correct) {
      online();
      return runTransaction(db,async tx=>{
        const calendar=ref('dailyQuizQueue','main'),author=ref('dailySuggestionState',who);
        const [queue,state]=await Promise.all([tx.get(calendar),tx.get(author)]);
        const current=queue.data();
        const previous=state.data();
        const today=quizDay();
        const sentDays=recordSuggestion(previous?.sentDays||[],today);
        const day=suggestionDay(current,previous?.day||0,today);
        const reserved=reserveSuggestion(current,day);
        online();
        tx.set(calendar,reserved.calendar);
        tx.set(author,{day,sentDays,movedTo:reserved.movedTo});
        tx.set(ref('dailySuggestions',String(day)),{day,by:who,prompt,choices,correct});
      });
    },
    answerDailyQuestion(day,choice,correct) {
      online();
      return runTransaction(db,async tx=>{
        const target=ref('dailyProgress',who),standing=ref('dailyStreaks',who);
        const previous=(await tx.get(target)).data();
        if(previous?.day===day)return previous;
        if(previous?.day>day)throw Error('A pergunta de hoje mudou. Reabra o app.');
        const streak=choice===correct?1+(previous?.day===day-1?previous.streak:0):0;
        const record=ref('dailyRecords',who);
        const best=(await tx.get(record)).data()?.best??0;
        const maximum=Math.max(previous?.streak??0,streak);
        const result={day,choice,streak};
        online();
        tx.set(target,result);
        if(maximum>best)tx.set(record,{best:maximum});
        if(streak>0)tx.set(standing,{day,streak});
        else tx.delete(standing);
        return result;
      });
    },
  };
}
