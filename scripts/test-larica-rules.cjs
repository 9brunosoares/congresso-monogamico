// Validação com documentos simulados no serviço oficial de regras.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {context} = require('./firebase-context.cjs');

(async()=>{
  const {CLUB_IDS,clubScores} = await import('../larica-model.js');
  const root='/databases/(default)/documents', club=root+'/larica/club';
  const now='2026-12-09T23:00:00.000Z', prior='2026-12-08T23:00:00.000Z';
  const mock=(fn,p,value)=>({function:fn,args:[{exactValue:p}],result:{value}});
  const event='/events/festa', image='data:image/jpeg;base64,abcd';
  const eventData={title:'Festa',start:Date.parse(now),place:'Pista',note:'',by:'caio',cancelled:false,updatedAt:now};
  const cases=[],labels=[];
  function check(label, {who='caio',uid=who+'-uid',linked=true,relative,absolute,method='create',data={},before={},mocks=[],allow=true}) {
    labels.push(label);
    cases.push({expectation:allow?'ALLOW':'DENY',request:{
      time:now,path:absolute||club+relative,method,
      auth:who?{uid,token:{email:who+'@congresso.app'}}:null,resource:{data},
    },resource:{data:before},functionMocks:[
      ...(who?[mock('get',root+'/people/'+who,{data:{uid:linked?uid:'outro'}})]:[]),...mocks,
    ]});
  }
  const active={...eventData,withMap:true,end:Date.parse(now)+3600000};
  check('evento novo recebe horário de cadastro',{relative:event,data:{...eventData,createdAt:now}});
  check('evento não recebe horário de cadastro falso',{relative:event,data:{...eventData,createdAt:prior},allow:false});
  check('edição preserva o cadastro',{relative:event,method:'update',before:{...eventData,createdAt:prior},data:{...eventData,createdAt:prior,title:'Editado'}});
  check('edição não redefine o cadastro',{relative:event,method:'update',before:{...eventData,createdAt:prior},data:{...eventData,createdAt:now},allow:false});
  const info={phone:'5511999999999',address:'',blood:'A+'};
  check('perfil do clube',{relative:'/memberInfo/caio',data:info});
  check('leitura individual',{relative:'/memberInfo/pig',method:'get'});
  check('sem acesso do arquivo',{relative:'/memberInfo/pig',method:'get',who:'felipe',allow:false});
  check('sem acesso externo',{relative:'/memberInfo/pig',method:'get',who:null,allow:false});
  check('sem edição alheia',{relative:'/memberInfo/pig',data:info,allow:false});
  check('telefone inválido',{relative:'/memberInfo/caio',data:{...info,phone:'javascript:abc'},allow:false});
  check('tipo inválido',{relative:'/memberInfo/caio',data:{...info,blood:'x'},allow:false});
  for(const method of ['get','delete']){
    check('rascunho próprio '+method,{relative:'/memberDrafts/caio',method});
    check('rascunho alheio '+method,{relative:'/memberDrafts/pig',method,allow:false});
  }
  check('retira Pix próprio',{relative:'/pix/caio',method:'delete'});
  check('não retira Pix alheio',{relative:'/pix/pig',method:'delete',allow:false});
  const parentFor=data=>mock('get',club+event,{data});
  const parent=parentFor(active);
  for(const who of CLUB_IDS) check(who+' cria evento',{who,relative:event,data:{...eventData,by:who}});
  for(const who of ['felipe','ibrahim','sadano',null])check('fora do clube '+who,{who,relative:event,method:'get',allow:false});
  check('conta sem vínculo',{linked:false,relative:event,data:eventData,allow:false});
  check('novo perfil lê somente seu cadastro',{relative:'',absolute:root+'/people/caio',method:'get'});
  check('novo perfil não lê chat do XVI',{absolute:root+'/chat/m',method:'get',allow:false});
  check('novo perfil não lê contas do XVI',{absolute:root+'/expenses/item',method:'get',allow:false});
  check('evento com autor falso',{relative:event,data:{...eventData,by:'thiaga'},allow:false});
  check('confirma presença em evento legado',{relative:event+'/rsvps/caio',data:{going:true,updatedAt:now},mocks:[parentFor(eventData)]});
  check('confirma presença em evento sem mapa',{relative:event+'/rsvps/caio',data:{going:true,updatedAt:now},mocks:[parentFor({...eventData,withMap:false,end:null})]});
  check('cadastro sem mapa',{relative:event,data:{...eventData,withMap:false,end:null}});
  check('horário de fim sem mapa',{relative:event,data:{...active,withMap:false}});
  check('link vazio',{relative:event,data:{...eventData,url:''}});
  check('link HTTPS de ingressos',{relative:event,data:{...active,withMap:false,url:'https://shotgun.live/events/festa-da-firma-2026?from=larica#tickets'}});
  for(const url of ['http://example.com','javascript:alert(1)','https://nome:senha@example.com','https://example.com/ espaço','https://em\u005C.example.com','https://example.com/'+('x'.repeat(2000))]){
    check('link inválido '+url.slice(0,40),{relative:event,data:{...eventData,url},allow:false});
  }
  check('cadastro com mapa e horário',{relative:event,data:active});
  check('mapa sem fim',{relative:event,data:{...active,end:null},allow:false});
  check('mapa com fim antes do início',{relative:event,data:{...active,end:active.start-1},allow:false});
  check('mapa marcado com valor inválido',{relative:event,data:{...active,withMap:'sim'},allow:false});
  check('edita presença de terceiro',{relative:event+'/rsvps/thiaga',data:{going:true,updatedAt:now},mocks:[parent],allow:false});
  check('igor publica mapa',{who:'igor',relative:event+'/maps/floor',data:{image,updatedAt:now},mocks:[parent]});
  check('outro perfil não publica mapa',{relative:event+'/maps/floor',data:{image,updatedAt:now},mocks:[parent],allow:false});
  check('foto do próprio perfil',{who:'sadano',relative:'/photos/sadano',data:{image,updatedAt:now}});
  check('foto de terceiro',{relative:'/photos/sadano',data:{image,updatedAt:now},allow:false});
  check('foto SVG bloqueada',{relative:'/photos/caio',data:{image:'data:image/svg+xml;base64,abcd',updatedAt:now},allow:false});
  check('marca posição',{relative:event+'/locations/caio',data:{status:'map',x:.42,y:.13,updatedAt:now},mocks:[parent,mock('exists',club+event+'/maps/floor',true)]});
  check('marca saída',{relative:event+'/locations/caio',data:{status:'gone',x:0,y:0,updatedAt:now},mocks:[parent]});
  check('posição de terceiro',{relative:event+'/locations/thiaga',data:{status:'gone',x:0,y:0,updatedAt:now},mocks:[parent],allow:false});
  check('posição fora do mapa',{relative:event+'/locations/caio',data:{status:'map',x:1.5,y:0,updatedAt:now},mocks:[parent],allow:false});
  const pending={...active,start:active.start+1};
  const ended={...active,start:active.start-3600000,end:active.start};
  const positionPath=event+'/locations/caio',positionPhotoPath=event+'/locationPhotos/caio';
  const position={status:'map',x:.42,y:.13,updatedAt:now,hasPhoto:true},reference={image,updatedAt:now};
  const floorExists=mock('exists',club+event+'/maps/floor',true);
  const positionAfter=mock('getAfter',club+positionPath,{data:position});
  const photoAfter=mock('getAfter',club+positionPhotoPath,{data:reference});
  const floorMock=(updatedAt=now)=>mock('get',club+event+'/maps/floor',{data:{image,updatedAt}});
  const readMocks=(data=position,map=floorMock())=>[parent,mock('get',club+positionPath,{data}),map];
  check('posição com foto no mesmo lote',{relative:positionPath,data:position,mocks:[parent,floorExists,photoAfter]});
  check('posição não aponta para foto anterior',{relative:positionPath,data:position,mocks:[parent,floorExists,
    mock('getAfter',club+positionPhotoPath,{data:{...reference,updatedAt:prior}})],allow:false});
  check('saída não pode ter foto',{relative:positionPath,data:{...position,status:'gone',x:0,y:0},mocks:[parent,photoAfter],allow:false});
  check('foto vinculada a posição própria',{relative:positionPhotoPath,data:reference,mocks:[parent,positionAfter]});
  check('foto pode ser substituída ao mover o marcador',{relative:positionPhotoPath,method:'update',before:{...reference,updatedAt:prior},data:reference,mocks:[parent,positionAfter]});
  check('foto sem posição correspondente é recusada',{relative:positionPhotoPath,data:reference,mocks:[parent,
    mock('getAfter',club+positionPath,{data:{...position,updatedAt:prior}})],allow:false});
  check('foto de posição de terceiro é recusada',{who:'thiaga',relative:positionPhotoPath,data:reference,mocks:[parent,positionAfter],allow:false});
  check('foto de posição exige JPEG',{relative:positionPhotoPath,data:{...reference,image:'https://example.com/photo.jpg'},mocks:[parent,positionAfter],allow:false});
  check('foto da posição visível a outro membro',{who:'thiaga',relative:positionPhotoPath,method:'get',before:reference,mocks:readMocks()});
  check('foto da posição não pode ser listada',{relative:event+'/locationPhotos',method:'list',mocks:readMocks(),allow:false});
  check('foto da posição fica dentro do clube',{who:'sadano',relative:positionPhotoPath,method:'get',before:reference,mocks:readMocks(),allow:false});
  check('foto antiga some ao trocar posição sem foto',{relative:positionPhotoPath,method:'get',before:reference,mocks:readMocks({...position,hasPhoto:false}),allow:false});
  check('foto fica oculta ao trocar a planta',{relative:positionPhotoPath,method:'get',before:reference,mocks:readMocks(position,floorMock('2026-12-09T23:00:01.000Z')),allow:false});
  const beforeStart='2026-12-09T22:59:00.000Z';
  check('foto anterior ao novo horário não reaparece',{relative:positionPhotoPath,method:'get',before:{...reference,updatedAt:beforeStart},
    mocks:readMocks({...position,updatedAt:beforeStart},floorMock(beforeStart)),allow:false});
  const expiredMocks=[parentFor({...active,start:Date.parse(prior)}),mock('get',club+positionPath,{data:{...position,updatedAt:prior}}),floorMock(prior)];
  check('foto expira com a posição',{relative:positionPhotoPath,method:'get',before:{...reference,updatedAt:prior},mocks:expiredMocks,allow:false});
  for(const [label,data] of [['futuro',pending],['encerrado',ended],['cancelado',{...active,cancelled:true}],['legado',eventData],['sem mapa',{...eventData,withMap:false,end:null}]]){
    const mocks=[parentFor(data)];
    check('posição oculta em evento '+label,{relative:event+'/locations/caio',method:'get',mocks,allow:false});
    check('lista de locais bloqueada em evento '+label,{relative:event+'/locations/caio',method:'list',mocks,allow:false});
    check('posição não grava em evento '+label,{relative:event+'/locations/caio',data:{status:'smoking',x:0,y:0,updatedAt:now},mocks,allow:false});
    check('foto oculta em evento '+label,{relative:positionPhotoPath,method:'get',before:reference,mocks,allow:false});
    check('foto não grava em evento '+label,{relative:positionPhotoPath,data:reference,mocks:[...mocks,positionAfter],allow:false});
    check('leitura do mapa em evento '+label,{relative:event+'/maps/floor',method:'get',mocks,allow:label==='futuro'});
  }
  check('só membro vinculado vê a prévia',{linked:false,relative:event+'/maps/floor',method:'get',mocks:[parentFor(pending)],allow:false});
  check('prévia exige login',{who:null,relative:event+'/maps/floor',method:'get',mocks:[parentFor(pending)],allow:false});
  check('mapa abre no início exato',{relative:event+'/maps/floor',method:'get',mocks:[parent]});
  check('posição visível durante o evento',{relative:event+'/locations/caio',method:'get',mocks:[parent]});
  check('Igor prepara mapa antes',{who:'igor',relative:event+'/maps/floor',data:{image,updatedAt:now},mocks:[parentFor(pending)]});
  check('Igor confere o mapa antes',{who:'igor',relative:event+'/maps/floor',method:'get',mocks:[parentFor(pending)]});
  check('Igor não marca localização antes',{who:'igor',relative:event+'/locations/igor',data:{status:'smoking',x:0,y:0,updatedAt:now},mocks:[parentFor(pending)],allow:false});
  check('Igor não carrega após acabar',{who:'igor',relative:event+'/maps/floor',data:{image,updatedAt:now},mocks:[parentFor(ended)],allow:false});
  const expense={title:'Pizza',payer:'thiaga',by:'caio',split:['caio','thiaga'],amountCents:5000,cancelled:false,updatedAt:now};
  check('lançamento do clube',{relative:'/expenses/e',data:expense});
  check('sem pessoas do XVI no novo rateio',{relative:'/expenses/e',data:{...expense,split:['felipe']},allow:false});
  check('pagamento próprio',{relative:'/payments/p',data:{from:'caio',to:'thiaga',cancelled:false,amountCents:5000,updatedAt:now}});
  check('pagamento de terceiro',{relative:'/payments/p',data:{from:'thiaga',to:'caio',cancelled:false,amountCents:5000,updatedAt:now},allow:false});
  const post={text:'oi',createdAt:now,struck:false}, receipt=club+'/chatReceipts/caio-uid/owned/m';
  check('chat pareado',{relative:'/messages/m',data:post,mocks:[mock('getAfter',receipt,{data:{owned:true}})]});
  check('chat sem comprovante',{relative:'/messages/m',data:post,mocks:[mock('getAfter',receipt,null)],allow:false});
  check('comprovante privado',{relative:'/chatReceipts/caio-uid/owned/m',who:'thiaga',method:'get',allow:false});
  const oldOrder=[...CLUB_IDS].reverse(),rank='/ranking/main',ballot='/ballots/caio';
  const previous={order:oldOrder,scores:clubScores(oldOrder),revision:1,updatedAt:prior};
  for(const updating of [false,true]) {
    const current={order:CLUB_IDS,scores:clubScores(CLUB_IDS),revision:updating?2:1,updatedAt:now};
    const old=updating?{voters:1,sums:previous.scores}:{voters:0,sums:{}};
    const next={voters:1,sums:current.scores};
    const mocks=[
      mock('exists',club+rank,updating),mock('get',club+rank,{data:old}),mock('getAfter',club+rank,{data:next}),
      mock('exists',club+ballot,updating),mock('get',club+ballot,{data:previous}),mock('getAfter',club+ballot,{data:current}),
    ];
    const method=updating?'update':'create';
    check('cédula '+method,{relative:ballot,method,data:current,before:previous,mocks});
    check('total '+method,{relative:rank,method,data:next,before:old,mocks});
    check('total adulterado '+method,{relative:rank,method,data:{...next,sums:{...next.sums,caio:50}},before:old,mocks,allow:false});
    check('contagem duplicada '+method,{relative:rank,method,data:{...next,voters:2},before:old,mocks,allow:false});
    check('cédula sem alterar total '+method,{relative:ballot,method,data:current,before:previous,
      mocks:mocks.map(m=>m.function==='getAfter'&&m.args[0].exactValue===club+rank?mock('getAfter',club+rank,{data:old}):m),allow:false});
  }
  check('ranking antes de votar',{relative:rank,method:'get',mocks:[mock('exists',club+ballot,false)],allow:false});
  check('ranking após votar',{relative:rank,method:'get',mocks:[mock('exists',club+ballot,true)]});
  const score={score:25,updatedAt:now},canPath='/canScores/caio';
  check('primeiro recorde de latinhas',{relative:canPath,data:score});
  check('recorde melhor de latinhas',{relative:canPath,method:'update',data:score,before:{score:24,updatedAt:prior}});
  check('recorde pior de latinhas',{relative:canPath,method:'update',data:score,before:{score:26,updatedAt:prior},allow:false});
  check('recorde igual de latinhas',{relative:canPath,method:'update',data:score,before:{score:25,updatedAt:prior},allow:false});
  check('recorde alheio de latinhas',{relative:'/canScores/thiaga',data:score,allow:false});
  check('recorde fracionário',{relative:canPath,data:{...score,score:9.5},allow:false});
  check('recorde acima da faixa',{relative:canPath,data:{...score,score:1001},allow:false});
  check('ranking de latinhas para membros',{relative:canPath,method:'list'});
  check('ranking de latinhas fechado a visitantes',{who:null,relative:canPath,method:'list',allow:false});

  const staged={...eventData,stages:['Esquenta','Festa']},rsvp=event+'/rsvps/caio';
  check('evento com etapas',{relative:event,data:staged});
  check('etapas repetidas',{relative:event,data:{...staged,stages:['Festa','Festa']},allow:false});
  check('presença apenas na festa',{relative:rsvp,data:{going:true,stages:['Festa'],updatedAt:now},mocks:[parentFor(staged)]});
  check('presença em etapa inexistente',{relative:rsvp,data:{going:true,stages:['After'],updatedAt:now},mocks:[parentFor(staged)],allow:false});
  check('presença divergente',{relative:rsvp,data:{going:false,stages:['Festa'],updatedAt:now},mocks:[parentFor(staged)],allow:false});
  const dateRange={...eventData,start:Date.parse('2027-07-01T03:00:00Z'),end:Date.parse('2027-07-06T03:00:00Z'),allDay:true,tentative:true};
  check('viagem com datas inteiras',{relative:event,data:dateRange});
  check('dia inteiro precisa acabar à meia-noite local',{relative:event,data:{...dateRange,end:dateRange.end-60000},allow:false});
  check('dia inteiro precisa de uma data final',{relative:event,data:{...dateRange,end:null},allow:false});
  check('dia inteiro não ativa localização',{relative:event,data:{...dateRange,withMap:true},allow:false});
  check('status provisório booleano',{relative:event,data:{...dateRange,tentative:'sim'},allow:false});
  const interest=event+'/interests/caio',going={going:true,updatedAt:now};
  check('registra interesse na viagem provisória',{relative:interest,data:going,mocks:[parentFor(dateRange)]});
  check('interesse de terceiro',{relative:interest,who:'thiaga',data:going,mocks:[parentFor(dateRange)],allow:false});
  check('não confirma presença em plano provisório',{relative:rsvp,data:going,mocks:[parentFor(dateRange)],allow:false});
  check('não se inscreve como interessado em evento confirmado',{relative:interest,data:going,mocks:[parentFor(eventData)],allow:false});
  check('resumo só permite get ao clube',{relative:'/chatStats/latest',method:'get'});
  check('resumo bloqueia conta arquivada',{who:'sadano',relative:'/chatStats/latest',method:'get',allow:false});
  check('resumo bloqueia quem está sem login',{who:null,relative:'/chatStats/latest',method:'get',allow:false});
  check('resumo bloqueia edição pelo cliente',{who:'bruno',relative:'/chatStats/latest',method:'update',allow:false});
  const today=Math.floor((Date.parse(now)-10800000)/86400000),daily='/dailyQuestions/'+today;
  const queuePath='/dailyQuizQueue/main',missingQueue=mock('exists',club+queuePath,false);
  const dailyKey=mock('get',club+daily,{data:{prompt:'Exemplo',choices:['A','B','C'],correct:1}});
  const legacyQuiz=[dailyKey,missingQueue];
  const progress='/dailyProgress/caio',hit={day:today,choice:1,streak:1};
  check('conta vinculada lê questão do dia',{relative:daily,method:'get',mocks:[missingQueue]});
  check('conta não lê questão futura',{relative:'/dailyQuestions/'+(today+1),method:'get',mocks:[missingQueue],allow:false});
  check('outra conta não lê meu progresso',{relative:progress,who:'thiaga',method:'get',allow:false});
  check('primeiro acerto',{relative:progress,data:hit,mocks:legacyQuiz});
  check('registra erro com streak zerado',{relative:progress,data:{...hit,choice:2,streak:0},mocks:legacyQuiz});
  check('erro zera a sequência anterior',{relative:progress,method:'update',before:{day:today-1,choice:0,streak:5},
    data:{...hit,choice:2,streak:0},mocks:legacyQuiz});
  check('acerto em dia consecutivo soma strike',{relative:progress,method:'update',before:{day:today-1,choice:0,streak:5},
    data:{...hit,streak:6},mocks:legacyQuiz});
  check('dia pulado reinicia a sequência',{relative:progress,method:'update',before:{day:today-2,choice:0,streak:5},data:hit,mocks:legacyQuiz});
  check('duas tentativas no dia',{relative:progress,method:'update',before:hit,data:{...hit,choice:2,streak:0},mocks:legacyQuiz,allow:false});
  check('streak inflado',{relative:progress,data:{...hit,streak:4},mocks:legacyQuiz,allow:false});
  check('resposta fora das três opções',{relative:progress,data:{...hit,choice:3,streak:0},mocks:legacyQuiz,allow:false});
  check('salvar sem questão cadastrada',{relative:progress,data:hit,allow:false});
  const tomorrow=today+1,proposed=today+2,tail=today+4, author='/dailySuggestionState/caio', suggestionPath='/dailySuggestions/'+proposed;
  const schedule={lockedThrough:tomorrow,through:tail,slots:{[tomorrow]:tomorrow,[proposed]:proposed,[tail]:tail}};
  const scheduled={...schedule,through:tail+1,slots:{...schedule.slots,[proposed]:-1,[tail+1]:proposed}};
  const proposalData={day:proposed,by:'caio',prompt:'Pergunta',choices:['A','B','C'],correct:1};
  const scheduleBefore=mock('get',club+queuePath,{data:schedule});
  const scheduleAfter=mock('getAfter',club+queuePath,{data:scheduled});
  const suggestionAfter=mock('getAfter',club+suggestionPath,{data:proposalData});
  const stateAfter={day:proposed,sentDays:[today],movedTo:tail+1};
  const authorAfter=mock('getAfter',club+author,{data:stateAfter});
  const batchMocks=[scheduleBefore,scheduleAfter,suggestionAfter,authorAfter];
  check('envia sugestão junto com a reserva',{relative:suggestionPath,data:proposalData,mocks:batchMocks});
  check('reserva data junto com a sugestão',{relative:author,data:stateAfter,mocks:batchMocks});
  check('desloca pergunta da data reservada para o fim',{relative:queuePath,method:'update',before:schedule,data:scheduled,mocks:batchMocks});
  check('fila não permite mexer na pergunta do Yuri',{relative:author,data:{...stateAfter,day:tomorrow},mocks:batchMocks,allow:false});
  check('fila não permite derrubar a pergunta deslocada',{relative:queuePath,method:'update',before:schedule,
    data:{...scheduled,slots:{...scheduled.slots,[tail+1]:tail}},mocks:batchMocks,allow:false});
  check('fila não permite substituir outra data',{relative:queuePath,method:'update',before:schedule,
    data:{...scheduled,slots:{...scheduled.slots,[tomorrow]:-1}},mocks:batchMocks,allow:false});
  check('fila não permite mexer na trava da data',{relative:queuePath,method:'update',before:schedule,
    data:{...scheduled,lockedThrough:today},mocks:batchMocks,allow:false});
  check('protege as próximas sugestões e respostas',{relative:suggestionPath,method:'get',allow:false});
  check('sugestão não recebe dados extras',{relative:suggestionPath,data:{...proposalData,uid:'caio-uid'},mocks:batchMocks,allow:false});
  check('segunda data em seis dias é bloqueada',{relative:author,method:'update',before:{day:proposed-6},data:stateAfter,mocks:batchMocks,allow:false});
  check('pode reservar após sete dias',{relative:author,method:'update',before:{day:proposed-7},data:stateAfter,mocks:batchMocks});
  check('um membro não agenda por outro',{relative:author,who:'thiaga',data:stateAfter,mocks:batchMocks,allow:false});
  const six=Array(6).fill(today-2);
  check('sétimo envio na janela é permitido',{relative:author,method:'update',before:{day:proposed-7,sentDays:six},
    data:{...stateAfter,sentDays:[...six,today]},mocks:batchMocks});
  check('oitavo envio na janela é bloqueado',{relative:author,method:'update',before:{day:proposed-7,sentDays:[today-6,...six]},
    data:{...stateAfter,sentDays:[...six,today]},mocks:batchMocks,allow:false});
  check('envio antigo sai da janela após sete dias',{relative:author,method:'update',before:{day:proposed-7,sentDays:[today-7,...six]},
    data:{...stateAfter,sentDays:[...six,today]},mocks:batchMocks});
  check('membro não apaga a contagem que já acumulou',{relative:author,method:'update',before:{day:proposed-7,sentDays:six},
    data:stateAfter,mocks:batchMocks,allow:false});
  const advance=today+45, advanceState={day:advance,sentDays:[today,today],movedTo:0}, advancePath='/dailySuggestions/'+advance;
  const advanceQueue={...schedule,through:advance,slots:{...schedule.slots,[advance]:-1}};
  const advanceQuestion={...proposalData,day:advance};
  const advanceMocks=[scheduleBefore,mock('getAfter',club+queuePath,{data:advanceQueue}),
    mock('getAfter',club+advancePath,{data:advanceQuestion}),mock('getAfter',club+author,{data:advanceState})];
  check('autor pode reservar outra pergunta com a anterior pendente',{relative:author,method:'update',
    before:{day:advance-7,sentDays:[today]},data:advanceState,mocks:advanceMocks});
  check('calendário pode marcar além do horizonte anterior',{relative:queuePath,method:'update',before:schedule,data:advanceQueue,mocks:advanceMocks});
  check('sugestão pode ser escrita junto com data distante',{relative:advancePath,data:advanceQuestion,mocks:advanceMocks});
  const selectedSlot=slot=>[mock('exists',club+queuePath,true),mock('get',club+queuePath,{data:{...schedule,slots:{[today]:slot}}})];
  check('sugestão visível para o clube no próprio dia',{relative:'/dailySuggestions/'+today,method:'get',mocks:selectedSlot(-1)});
  check('gabarito usa a sugestão do dia',{relative:progress,data:hit,mocks:[
    ...selectedSlot(-1),mock('get',club+'/dailySuggestions/'+today,{data:proposalData})
  ]});
  check('pergunta original fica oculta enquanto roda sugestão',{relative:daily,method:'get',mocks:selectedSlot(-1),allow:false});
  check('pergunta deslocada pode ser lida no dia de destino',{relative:'/dailyQuestions/'+(today-2),method:'get',mocks:selectedSlot(today-2)});
  check('fora do clube não lê fila',{relative:queuePath,method:'get',who:'sadano',allow:false});
  const standing='/dailyStreaks/caio',streak={day:today,streak:1};
  const progressAfter=data=>mock('getAfter',club+progress,{data});
  const record='/dailyRecords/caio';
  check('clube consulta recorde individual',{relative:record,method:'get'});
  check('recorde privado do clube',{relative:record,method:'get',who:'sadano',allow:false});
  check('primeiro acerto registra recorde',{relative:record,data:{best:1},mocks:[progressAfter(hit)]});
  check('recorde sobe com a sequência',{relative:record,method:'update',before:{best:1},data:{best:2},mocks:[progressAfter({...hit,streak:2})]});
  check('preserva sequência anterior ao erro',{relative:record,data:{best:4},mocks:[progressAfter({...hit,streak:0}),mock('exists',club+progress,true),mock('get',club+progress,{data:{...hit,day:today-1,streak:4}})]});
  check('bloqueia recorde inventado',{relative:record,data:{best:5},mocks:[progressAfter(hit),mock('exists',club+progress,false)],allow:false});
  check('recorde nunca diminui',{relative:record,method:'update',before:{best:3},data:{best:1},mocks:[progressAfter(hit)],allow:false});
  check('bloqueia recorde de terceiro',{relative:record,who:'igor',data:{best:1},mocks:[progressAfter(hit)],allow:false});
  check('recorde não inclui alternativa',{relative:record,data:{best:1,choice:1},mocks:[progressAfter(hit)],allow:false});
  check('recorde não pode ser apagado',{relative:record,method:'delete',before:{best:3},allow:false});
  check('membro lê as ofensivas do clube',{relative:standing,method:'list'});
  check('ofensivas fora do clube ficam ocultas',{relative:standing,who:'sadano',method:'list',allow:false});
  check('ofensivas exigem login',{relative:standing,who:null,method:'get',allow:false});
  check('ofensiva é criada junto com o acerto',{relative:standing,data:streak,mocks:[progressAfter(hit)]});
  check('ofensiva pode subir com acertos consecutivos',{relative:standing,method:'update',before:streak,
    data:{...streak,streak:2},mocks:[progressAfter({...hit,streak:2})]});
  check('ofensiva não pode incluir a resposta',{relative:standing,data:{...streak,choice:1},mocks:[progressAfter(hit)],allow:false});
  check('ofensiva não pode aumentar sem acerto',{relative:standing,data:{...streak,streak:2},mocks:[progressAfter(hit)],allow:false});
  check('ofensiva não pode ser atribuída a outro dia',{relative:standing,data:{...streak,day:today+1},mocks:[progressAfter(hit)],allow:false});
  check('ofensiva só pode ser lançada pelo próprio membro',{relative:standing,who:'thiaga',data:streak,mocks:[progressAfter(hit)],allow:false});
  check('erro remove a ofensiva da faixa',{relative:standing,method:'delete',before:streak,mocks:[progressAfter({...hit,choice:2,streak:0})]});
  check('acerto não pode remover a ofensiva',{relative:standing,method:'delete',before:streak,mocks:[progressAfter(hit)],allow:false});
  check('um membro não remove a ofensiva de outro',{relative:standing,who:'thiaga',method:'delete',
    before:streak,mocks:[progressAfter({...hit,choice:2,streak:0})],allow:false});
  const poll='/votings/agenda/polls/p', chatPoll='/votings/chat/polls/p', vote=poll+'/votes/caio-uid';
  const question={question:'Bora?',choices:['Sexta','Sábado'],counts:{},total:0,by:'caio',event:'',createdAt:now};
  const nextQuestion={...question,counts:{b:1},total:1};
  const pairedVote=[
    mock('get',club+poll,{data:question}),mock('getAfter',club+poll,{data:nextQuestion}),
    mock('getAfter',club+vote,{data:{choice:'b'}}),mock('exists',club+vote,false)
  ];
  check('proposta de rolê',{relative:poll,data:question});
  check('proposta no escopo incorreto',{relative:poll.replace('/agenda/','/outro/'),data:question,allow:false});
  check('votação do chat sem autor no documento',{relative:chatPoll,data:{...question,by:''}});
  check('votação do chat com autor público',{relative:chatPoll,data:question,allow:false});
  check('votação fora do clube',{who:'sadano',relative:poll,method:'list',allow:false});
  check('comprovante só do titular',{relative:vote,who:'thiaga',method:'get',allow:false});
  check('voto pareado',{relative:vote,data:{choice:'b'},mocks:pairedVote});
  check('agregado pareado',{relative:poll,method:'update',before:question,data:nextQuestion,mocks:pairedVote});
  check('contagem inflada',{relative:poll,method:'update',before:question,data:{...nextQuestion,total:2},mocks:pairedVote,allow:false});
  check('contagem em outra opção',{relative:poll,method:'update',before:question,data:{...nextQuestion,counts:{a:1,b:1}},mocks:pairedVote,allow:false});
  check('segunda resposta não altera agregado',{relative:poll,method:'update',before:question,data:nextQuestion,
    mocks:pairedVote.filter(m=>m.function!=='exists').concat(mock('exists',club+vote,true)),allow:false});
  const cutoff=Date.parse(now)-48*60*60*1000;
  function checkPollAge(scope,creation,allow) {
    const path=scope==='chat'?chatPoll:poll, receipt=path+'/votes/caio-uid';
    const before={...question,by:scope==='chat'?'':'caio',createdAt:new Date(creation).toISOString()};
    const after={...before,counts:{b:1},total:1};
    const mocks=[mock('get',club+path,{data:before}),mock('getAfter',club+path,{data:after}),
      mock('getAfter',club+receipt,{data:{choice:'b'}}),mock('exists',club+receipt,false)];
    const prefix=scope+' '+new Date(creation).toISOString();
    check(prefix+' comprovante',{relative:receipt,data:{choice:'b'},mocks,allow});
    check(prefix+' agregado',{relative:path,method:'update',before,data:after,mocks,allow});
  }
  checkPollAge('chat',cutoff+1,true);
  checkPollAge('chat',cutoff,false);
  checkPollAge('chat',cutoff-1,false);
  checkPollAge('agenda',cutoff-1,true);
  check('membro pode ler resultado de votação antiga',{relative:chatPoll,method:'get'});
  const eventId='proposta-p', converted={...staged,proposal:'p'}, closed={...question,event:eventId}, convertedPath='/events/'+eventId;
  const pairing=[
    mock('get',club+poll,{data:question}),mock('getAfter',club+poll,{data:closed}),
    mock('exists',club+convertedPath,false),mock('getAfter',club+convertedPath,{data:converted})
  ];
  check('evento e proposta pareados',{relative:convertedPath,data:converted,mocks:pairing});
  check('conversão de proposta',{relative:poll,method:'update',before:question,data:closed,mocks:pairing});
  check('conversão por terceiro',{who:'thiaga',relative:poll,method:'update',before:question,data:closed,mocks:pairing,allow:false});
  check('proposta convertida para de aceitar votos',{relative:poll,method:'update',before:closed,data:{...nextQuestion,event:eventId},mocks:pairedVote,allow:false});
  const itemPath='/foundItems/cabo', photoPath=itemPath+'/photos/main', counterPath='/foundSettings/protocol';
  const counter={number:1,item:'cabo'},item={number:1,title:'Cabo',place:'Sala',note:'',by:'caio',claim:'',returned:false,hasPhoto:true,createdAt:now};
  const protocol=[
    mock('getAfter',club+itemPath,{data:item}),mock('getAfter',club+counterPath,{data:counter}),
    mock('exists',club+itemPath,false),mock('existsAfter',club+photoPath,true)
  ];
  check('primeiro protocolo pareado',{relative:counterPath,data:counter,mocks:protocol});
  check('não pula a sequência',{relative:counterPath,data:{...counter,number:100},mocks:protocol,allow:false});
  check('novo objeto com foto e protocolo',{relative:itemPath,data:item,mocks:protocol});
  check('objeto sem contador pareado',{relative:itemPath,data:item,mocks:[mock('existsAfter',club+photoPath,true)],allow:false});
  check('foto do objeto',{relative:photoPath,data:{image,updatedAt:now},mocks:protocol});
  check('objeto sem foto',{relative:itemPath,data:{...item,hasPhoto:false},
    mocks:[mock('getAfter',club+counterPath,{data:counter}),mock('existsAfter',club+photoPath,false)]});
  const claimed={...item,claim:'thiaga'};
  check('membro reconhece objeto',{who:'thiaga',relative:itemPath,method:'update',before:item,data:claimed});
  check('terceiro não assume reivindicação',{who:'igor',relative:itemPath,method:'update',before:claimed,data:{...item,claim:'igor'},allow:false});
  check('titular desfaz reivindicação',{who:'thiaga',relative:itemPath,method:'update',before:claimed,data:item});
  check('registrante dá baixa',{relative:itemPath,method:'update',before:claimed,data:{...claimed,returned:true}});
  check('membro não dá baixa no item de terceiro',{who:'thiaga',relative:itemPath,method:'update',before:claimed,data:{...claimed,returned:true},allow:false});
  check('objeto devolvido não pode ser reaberto',{relative:itemPath,method:'update',before:{...claimed,returned:true},data:claimed,allow:false});


  const memoryPath='/memories/momento',memoryPhotoPath=memoryPath+'/photo/main';
  const memory={by:'caio',title:'Noite no clube',caption:'A primeira festa do ano',date:'2026-01-14',createdAt:now};
  const memoryRecord=mock('get',club+memoryPath,{data:memory});
  const memoryAfter=mock('getAfter',club+memoryPath,{data:memory});
  const memoryImage={image,updatedAt:now};
  const newMemoryMocks=[mock('exists',club+memoryPhotoPath,false),mock('existsAfter',club+memoryPhotoPath,true)];
  const newMemoryPhotoMocks=[mock('exists',club+memoryPath,false),memoryAfter];
  check('membro abre a ficha da memória',{relative:memoryPath,method:'get',before:memory});
  check('membro abre a foto da memória',{relative:memoryPhotoPath,method:'get',before:memoryImage});
  for(const who of ['sadano',null]){
    check('ficha da memória bloqueada a quem está fora do clube',{who,relative:memoryPath,method:'get',before:memory,allow:false});
    check('foto da memória bloqueada a quem está fora do clube',{who,relative:memoryPhotoPath,method:'get',before:memoryImage,allow:false});
  }
  check('cria memória com foto no mesmo lote',{relative:memoryPath,data:memory,mocks:newMemoryMocks});
  check('cria memória sem informar a data do momento',{relative:memoryPath,data:{...memory,date:''},mocks:newMemoryMocks});
  for(const bad of [{by:'igor'},{title:''},{caption:''},{caption:'x'.repeat(601)},{createdAt:prior},{url:'https://example.com'}]){
    check('memória inválida '+Object.keys(bad)[0],{relative:memoryPath,data:{...memory,...bad},mocks:newMemoryMocks,allow:false});
  }
  check('ficha sem foto é recusada',{relative:memoryPath,data:memory,mocks:[mock('exists',club+memoryPhotoPath,false),mock('existsAfter',club+memoryPhotoPath,false)],allow:false});
  check('anexa foto na criação da própria memória',{relative:memoryPhotoPath,data:memoryImage,mocks:newMemoryPhotoMocks});
  check('anexo com SVG é recusado',{relative:memoryPhotoPath,data:{image:'data:image/svg+xml;base64,abcd',updatedAt:now},mocks:newMemoryPhotoMocks,allow:false});
  check('terceiro não anexa foto',{who:'igor',relative:memoryPhotoPath,data:memoryImage,mocks:newMemoryPhotoMocks,allow:false});
  check('não altera ficha existente',{relative:memoryPath,method:'update',before:memory,data:{...memory,title:'Outro título'},allow:false});
  check('autor apaga ficha e foto juntas',{relative:memoryPath,method:'delete',before:memory,mocks:[mock('existsAfter',club+memoryPhotoPath,false)]});
  check('autor não apaga ficha mantendo foto',{relative:memoryPath,method:'delete',before:memory,mocks:[mock('existsAfter',club+memoryPhotoPath,true)],allow:false});
  check('autor apaga foto e ficha juntas',{relative:memoryPhotoPath,method:'delete',before:memoryImage,mocks:[memoryRecord,mock('existsAfter',club+memoryPath,false)]});
  check('terceiro não apaga ficha',{who:'igor',relative:memoryPath,method:'delete',before:memory,mocks:[mock('existsAfter',club+memoryPhotoPath,false)],allow:false});
  check('terceiro não apaga foto',{who:'igor',relative:memoryPhotoPath,method:'delete',before:memoryImage,mocks:[memoryRecord,mock('existsAfter',club+memoryPath,false)],allow:false});

  const c=await context();
  try {
    const {Client}=require(path.join(c.root,'lib/apiv2.js'));
    const {rulesOrigin}=require(path.join(c.root,'lib/api.js'));
    const client=new Client({urlPrefix:rulesOrigin(),apiVersion:'v1',auth:true});
    const source={files:[{name:'firestore.rules',content:fs.readFileSync('firestore.rules','utf8')}]};
    for(let offset=0;offset<cases.length;offset+=20){
      const {body}=await client.post('/projects/congresso-monogamico:test',
        {source,testSuite:{testCases:cases.slice(offset,offset+20)}},{skipLog:{body:true}});
      assert.deepEqual((body.issues||[]).filter(issue=>issue.severity==='ERROR'),[]);
      assert.equal(body.testResults.length,Math.min(20,cases.length-offset));
      body.testResults.forEach((test,index)=>assert.equal(test.state,'SUCCESS',
        labels[offset+index]+' '+JSON.stringify(test.debugMessages)));
    }
    console.log(cases.length+' cenários da Larica aprovados.');
  } finally {await c.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
