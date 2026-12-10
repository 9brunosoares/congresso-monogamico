const assert=require('node:assert/strict');
const fs=require('node:fs');
const {context}=require('./firebase-context.cjs');

(async()=>{
  const [file,firstDate,...flags]=process.argv.slice(2);
  assert.ok(file&&/^\d{4}-\d{2}-\d{2}$/.test(firstDate),'Informe o JSON aprovado e a primeira data no formato AAAA-MM-DD.');
  const start=Date.parse(firstDate+'T00:00:00Z');
  assert.ok(Number.isFinite(start)&&new Date(start).toISOString().slice(0,10)===firstDate,'Data de estreia inválida.');
  const questions=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(questions.length,10,'A campanha prevê dez perguntas.');
  for(const question of questions){
    const {prompt,choices,correct}=question;
    assert.deepEqual(Object.keys(question).sort(),['choices','correct','prompt']);
    assert.ok(typeof prompt==='string'&&prompt.trim()&&prompt.length<=200);
    assert.ok(Array.isArray(choices)&&choices.length===3&&new Set(choices).size===3);
    assert.ok(choices.every(label=>typeof label==='string'&&label.trim()&&label.length<=80));
    assert.ok(Number.isInteger(correct)&&correct>=0&&correct<choices.length);
  }

  const c=await context();
  try{
    const collection=c.db.collection('larica/club/dailyQuestions');
    const refs=questions.map((_,index)=>collection.doc(String(start/86_400_000+index)));
    const apply=flags.includes('--apply');
    const count=await c.db.runTransaction(async tx=>{
      const current=await tx.getAll(...refs);
      for(const [index,doc] of current.entries()){
        if(doc.exists)assert.deepEqual(doc.data(),questions[index],`A pergunta de ${doc.id} já tem outro conteúdo.`);
        else if(apply)tx.create(doc.ref,questions[index]);
      }
      return current.filter(doc=>!doc.exists).length;
    });
    if(apply){
      const saved=await c.db.getAll(...refs);
      assert.deepEqual(saved.map(doc=>doc.data()),questions);
    }
    console.log(JSON.stringify({applied:apply,firstDate,lastDate:new Date(start+9*86_400_000).toISOString().slice(0,10),questions:questions.length,pendingBeforeRun:count}));
  }finally{await c.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
