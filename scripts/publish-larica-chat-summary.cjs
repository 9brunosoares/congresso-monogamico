const assert=require('node:assert/strict');
const fs=require('node:fs');
const {FieldValue}=require('firebase-admin/firestore');
const {context}=require('./firebase-context.cjs');

const day=date=>Date.parse(date+'T00:00:00-03:00');
const planned=[
  {
    id:'pride-madri-2027',title:'Pride Madri 2027',place:'Madri, Espanha',tentative:true,
    start:day('2027-07-01'),end:day('2027-07-06'),
    note:'A ideia do grupo é aproveitar a Pride de 1º a 5 de julho, com o sábado, dia 3, como referência. Marque seu interesse para ajudar a fechar o plano.',
  },
  {
    id:'fernando-de-noronha-2027',title:'Fernando de Noronha',place:'Fernando de Noronha, PE',tentative:true,
    start:day('2027-10-04'),end:day('2027-10-13'),
    note:'A conversa propõe chegar no dia 4 e emendar com o feriado de 12 de outubro. As datas ainda estão em aberto.',
  },
  {
    id:'xvii-congresso-monogamico-2027',title:'XVII Congresso Monogâmico',place:'',tentative:false,
    start:day('2027-11-11'),end:day('2027-11-15'),note:'',
  },
];

(async()=>{
  const [file,...flags]=process.argv.slice(2);
  assert.ok(file,'Informe o JSON gerado pelo script larica-chat-summary.py.');
  const summary=JSON.parse(fs.readFileSync(file,'utf8'));
  const {CLUB_IDS}=await import('../larica-model.js');
  assert.deepEqual(Object.keys(summary).sort(),['activeDays','busiestDate','busiestDayMessages','busiestHour','counts','end','messages','polls','start','stickers'].sort());
  const validDate=value=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)&&Number.isFinite(day(value));
  assert.ok([summary.start,summary.end,summary.busiestDate].every(validDate));
  assert.ok(summary.start<=summary.busiestDate&&summary.busiestDate<=summary.end);
  const counts=Object.entries(summary.counts);
  assert.ok(counts.length&&counts.every(([id,n])=>CLUB_IDS.includes(id)&&Number.isSafeInteger(n)&&n>0));
  assert.equal(counts.reduce((total,[,n])=>total+n,0),summary.messages);
  assert.ok([summary.activeDays,summary.busiestDayMessages,summary.busiestHour,summary.polls,summary.stickers]
    .every(n=>Number.isSafeInteger(n)&&n>=0));
  assert.ok(summary.busiestHour<24&&summary.activeDays>0&&summary.busiestDayMessages<=summary.messages
    &&summary.stickers<=summary.messages&&summary.polls<=summary.messages);
  const firebase=await context();
  try{
    const club=firebase.db.doc('larica/club'),stats=club.collection('chatStats').doc('latest');
    const seed=flags.includes('--seed-schedule'),apply=flags.includes('--apply');
    const updated=await firebase.db.runTransaction(async tx=>{
      const current=(await tx.get(stats)).data();
      const existing=seed?(await tx.get(club.collection('events'))).docs:[];
      if(current&&current.end>summary.end)throw Error('Já existe uma exportação mais recente publicada.');
      const toAdd=seed?planned.filter(event=>!existing.some(doc=>doc.id===event.id
        ||(!doc.data().cancelled&&doc.data().title===event.title&&doc.data().start===event.start))):[];
      const conference=planned.find(event=>event.id==='xvii-congresso-monogamico-2027');
      const priorConference=existing.find(doc=>doc.id===conference.id);
      const old=priorConference?.data();
      const normalizeConference=old&&!old.cancelled&&!old.allDay&&!old.withMap&&old.by==='bruno'
        && old.start===conference.start&&old.end===conference.end-60000
        && old.note==='De 11 a 14 de novembro de 2027. Horários a definir.';
      if(apply){
        tx.set(stats,summary);
        for(const {id,...event} of toAdd)tx.create(club.collection('events').doc(id),{
          ...event,allDay:true,withMap:false,by:'bruno',cancelled:false,updatedAt:FieldValue.serverTimestamp(),
        });
        if(normalizeConference)tx.update(priorConference.ref,{
          allDay:true,end:conference.end,updatedAt:FieldValue.serverTimestamp(),
        });
      }
      return toAdd.map(event=>event.id);
    });
    if(apply)assert.equal((await stats.get()).data().messages,summary.messages);
    console.log(JSON.stringify({applied:apply,window:[summary.start,summary.end],eventsToAdd:updated}));
  }finally{await firebase.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
