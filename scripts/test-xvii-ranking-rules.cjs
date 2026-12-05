// Avalia regras no serviço oficial com dados simulados, sem criar documentos.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {context} = require('./firebase-context.cjs');

(async () => {
  const {ALL} = await import('../roster.js');
  const {rankingPoints} = await import('../xvii-ranking-model.js');
  const root = '/databases/(default)/documents';
  const tally = root + '/xviiRanking/main';
  const time = '2026-12-04T15:00:00.000Z';
  const cases = [];
  const labels = [];
  const mock = (fn, location, value) => ({function:fn,args:[{exactValue:location}],result:{value}});

  function add(label, {who='bruno', target='total', method='create', updating=false,
    voted=false, guest=false, linked=true, ballotUpdate, totalUpdate, foreign=false,
    withBallot=true, withTotal=true, allowed=true}={}) {
    const ballot = root + '/xviiRankingBallots/' + who;
    const uid = who + '-uid';
    const order = [who, ...ALL.filter(id => id !== who)];
    const original = {order, createdAt:time};
    const before = updating ? {voters:1, sums:rankingPoints([...ALL].reverse())} : {voters:0,sums:{}};
    const after = {voters:before.voters+1, sums:Object.fromEntries(
      Object.entries(rankingPoints(order)).map(([id, points]) => [id, (before.sums[id] ?? 0) + points])
    )};
    ballotUpdate?.(original);
    totalUpdate?.(after);
    labels.push(label);
    cases.push({
      expectation:allowed?'ALLOW':'DENY',
      request:{
        auth:guest?null:{uid,token:{email:who+'@congresso.app'}},
        time, method,
        path:target==='total'?tally:foreign?root+'/xviiRankingBallots/pig':ballot,
        resource:{data:target==='total'?after:original},
      },
      resource:{data:target==='total'?before:original},
      functionMocks:[
        mock('get',root+'/people/'+who,{data:{uid:linked?uid:'someone-else'}}),
        mock('exists',ballot,voted), mock('getAfter',ballot,withBallot?{data:original}:null),
        mock('exists',tally,updating), mock('get',tally,updating?{data:before}:null),
        mock('getAfter',tally,withTotal?{data:after}:null),
      ],
    });
  }

  for (const who of ALL) add('voto próprio incluído: '+who,{who,target:'ballot',updating:true});
  add('primeiro agregado');
  add('segundo agregado',{who:'igor',method:'update',updating:true});
  add('primeiro voto',{target:'ballot'});
  add('leitura do próprio comprovante',{target:'ballot',method:'get'});
  add('leitura do total após envio',{method:'get',voted:true});
  for (const [label, options] of [
    ['total antes de votar',{method:'get'}],
    ['visitante',{method:'get',guest:true,voted:true}],
    ['sem vínculo',{method:'get',linked:false,voted:true}],
    ['leitura de voto alheio',{method:'get',target:'ballot',foreign:true}],
    ['envio como outra pessoa',{target:'ballot',foreign:true}],
    ['listagem de votos',{method:'list',target:'ballot'}],
    ['alteração de voto',{method:'update',target:'ballot'}],
    ['exclusão de voto',{method:'delete',target:'ballot'}],
    ['voto duplicado',{method:'update',updating:true,voted:true}],
    ['voto avulso',{target:'ballot',withTotal:false}],
    ['incremento avulso',{withBallot:false}],
    ['pontos alterados',{totalUpdate:d=>d.sums.bruno++}],
    ['pontuação decimal',{totalUpdate:d=>{d.sums.bruno=12.5;}}],
    ['contagem extra',{totalUpdate:d=>d.voters++}],
    ['campo extra',{totalUpdate:d=>{d.voter='igor';}}],
    ['nome repetido',{ballotUpdate:d=>{d.order[1]=d.order[0];}}],
    ['nome desconhecido',{ballotUpdate:d=>{d.order[1]='outra-pessoa';}}],
    ['nome ausente',{ballotUpdate:d=>d.order.pop()}],
    ['timestamp incorreto',{ballotUpdate:d=>{d.createdAt='2026-12-03T15:00:00.000Z';}}],
  ]) add(label,{...options,allowed:false});

  const c = await context();
  try {
    const {Client} = require(path.join(c.root,'lib/apiv2.js'));
    const {rulesOrigin} = require(path.join(c.root,'lib/api.js'));
    const client = new Client({urlPrefix:rulesOrigin(),apiVersion:'v1',auth:true});
    const source = {files:[{name:'firestore.rules',content:fs.readFileSync('firestore.rules','utf8')}]};
    for (let offset=0; offset<cases.length; offset+=20) {
      const response = await client.post('/projects/congresso-monogamico:test',
        {source,testSuite:{testCases:cases.slice(offset,offset+20)}},{skipLog:{body:true}});
      const {issues=[],testResults=[]} = response.body;
      assert.deepEqual(issues.filter(issue=>issue.severity==='ERROR'),[]);
      assert.equal(testResults.length,Math.min(20,cases.length-offset));
      for (const [index, result] of testResults.entries()) {
        assert.equal(result.state,'SUCCESS',labels[offset+index]+' '+JSON.stringify(result.debugMessages));
      }
    }
    console.log(cases.length+' cenários do ranking XVII aprovados.');
  } finally { await c.close(); }
})().catch(error => { console.error(error.message); process.exitCode=1; });
