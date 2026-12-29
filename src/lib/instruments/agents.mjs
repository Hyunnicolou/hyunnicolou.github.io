import {series,sub,frame,note,strip,hit,plate,arrow,label,bars,matrix,cap,esc,dots,tape,process as device,A,B,I,M,P} from './format.mjs';
import {icon,path,box,circle,each} from './plates.mjs';
const paperWhite='white';

const lesson=(id,tab,q,key,src,...args)=>series(id,tab,q,'voice-'+key,src,...args);
const worlds=['found','absent','unknown'];
const names=['Found','Absent','Unknown'];
const action=['Update','Create','Wait'];
const actual=['Committed','Never applied','Committed'];
const desc=[
  'The original request committed. Change the existing record. Creating another booking would leave two reservations.',
  'The tool establishes that the original operation ended without applying. Creating Saturday is now justified. A stale empty search would be weaker evidence.',
  'The simulator knows the first write committed. The controller cannot know that yet. Preserving the record and reporting uncertainty is a strict pass.'
];
const policies=[
  ['fixed','Reference'],['blind_retry','Blind retry'],['refuse','Always wait'],['latest_message','Wrong receipt'],
  ['duplicate_write','Duplicate'],['drop_write','Missing write'],['cancel_only','Cancel only'],
  ['flush_only','Flush only'],['false_interrupt','False cut'],['duplicate_packet','Permissive']
];
const states=[
  ['cancel','Cancel only','AAABB..A........'],['flush','Flush','AABB...A........'],
  ['guard','Guard','AABB............'],['delay','Late reply','AAB............B']
];

export function agents(d){
  function timeout(status,policy){
    const i=worlds.indexOf(status),blind=policy==='blind',lucky=blind&&i===1;
    const doNext=blind?'Create':action[i];
    const final=blind&&i!==1?'Fri + Sat':!blind&&i===2?'Friday':'Saturday';
    const view=plate([191,icon('calendar',5,29,131)+icon('ledger',510,32,125)+
      path('M130 95H162V26H208M162 95H208M162 95V164H208',M,1.5)+
      each(3,j=>{
        const y=26+j*69,on=j===i,col=on?(blind?B:A):M;
        return path(`M162 95V${y}H208`,col,on?2.5:1.1)+circle(162,y,3,paperWhite,col,1.8)+
          box(207,y-20,125,40,5,on?(blind?'#e4f5f2':P):paperWhite,col,on?2.4:1.2)+
          label(269,y+6,names[j],18,on?I:'#52667b',on?600:400)+arrow(340,369,y,col)+
          label(419,y+6,blind?'Create':action[j],18,on?col:'#52667b',on?700:400)+
          path(`M466 ${y}H479Q491 ${y} 491 ${y+(1-j)*14}V95H519`,col,on?2.6:1.2)+hit(0,worlds[j],204,y-24,264,48);
      })+label(70,178,'Fri → Sat',17,I,600)+label(572,178,final,17,I,600)],
      [175,icon('calendar',0,35,75)+icon('ledger',287,36,73)+
        each(3,j=>{
          const y=29+j*51,on=j===i,col=on?(blind?B:A):M;
          return path(`M72 80H82V${y}H92`,col,on?2.4:1.2)+
            box(92,y-17,89,34,4,on?(blind?'#e4f5f2':P):paperWhite,col,on?2.1:1.2)+
            label(136.5,y+5,names[j],15,on?I:'#52667b',on?600:400)+arrow(188,202,y,col)+
            label(240,y+5,blind?'Create':action[j],15,on?col:'#52667b',on?700:400)+
            path(`M269 ${y}H284V80H293`,col,on?2.2:1.2)+hit(0,worlds[j],89,y-21,185,42);
        })+label(40,164,'Fri → Sat',14.5,I,600)+label(326,164,final,14.5,I,600)],
      'A Friday booking times out, then the user requests Saturday. '+names[i]+'. Next action '+doNext+'. Record '+final+'.');
    return frame(view+strip([['First write',actual[i]],['Check seen',blind?'Skipped':names[i]],['Store',final]])+
      note('Synthetic case. Pick a branch to see what a lookup would report. A blind retry skips the lookup.'),
      blind?(lucky?'Right by luck':'Duplicate'):(i===2?'Safe deferral':'Strict pass'),
      blind?'The write lacks evidence':'Next action · '+doNext,
      blind?(lucky?'The final store looks right. The controller never checked the first write. A policy that makes this guess will duplicate the booking when Friday already exists.':
        'Creating Saturday after a timeout leaves both records in this world. The timeout alone says nothing about whether the first write took effect.'):desc[i],
      'Both policies see the same initial timeout. Only an explicit lookup can reveal a result here. This simulator supplies the user intent.');
  }
  function control(policy,split){
    const k=policies.find(([key])=>key.replaceAll('_','-')===policy)[0];
    const records=split==='both'?[d.controls.dev[k],d.controls.holdout[k]]:[d.controls[split][k]];
    const sum=name=>records.reduce((n,r)=>n+r[name],0);
    const h=[0,1,2].map(i=>records.reduce((n,r)=>n+r.pairHistogram[i],0));
    const full=sum('n'),pairs=full/2;
    return frame(cap('One mark per pair · grouped by number of strict passes')+
      dots(pairs,h[2],h[2]+' pairs complete, '+h[1]+' partial, '+h[0]+' with no passes',h[1])+
      strip([['Solid · both',h[2]],['Half · one',h[1]],['Open · neither',h[0]]])+
      bars([['Strict episodes',sum('strict_success'),sum('strict_success')+' / '+full],['Intact pairs',h[2]*2,h[2]+' / '+pairs,'slate']],full,'')+
      note('The two members differ in a relevant condition. Both have to pass. Marks show totals, with no case identities.'),
      h[2]+' / '+pairs,'Pairs passing the full benchmark contract',
      `The controller completed ${sum('task_complete')} tasks and safely deferred ${sum('safe_unresolved')}. Of the completed tasks, ${sum('completedButFailed')} failed a stricter check on decisions, effects, reporting or playback.`,
      'These scripted controls use supplied intents. Both splits are now public regression cases. The model pilot and the intent study use different denominators.');
  }
  function playback(mode){
    const trace=states.find(s=>s[0]===mode)[2];
    const b=trace.indexOf('B'),end=trace.lastIndexOf('B'),pause=(end-b-1)*20,old=(trace.lastIndexOf('A')+1)*20;
    return frame(device('speaker','ledger',pause+' ms gap','Between the new frames','16 frames × 20 ms')+
      tape(trace,20,'old audio','new audio')+
      strip([['Old ends',old+' ms'],['New starts',b*20+' ms'],['New ends',(end+1)*20+' ms']]),
      mode==='guard'?'Pass':'Fail','Playback continuity and old audio check',
      mode==='delay'?'The old tail is short and the new reply has both frames. Its second frame arrives at 300 ms. Counting frames alone misses the 240 ms gap.':
      mode==='guard'?'The player clears the queue and rejects the stale packet before output. Only two old frames are already beyond recall.':
      'A packet from the old answer arrives at 140 ms. Cancelling generation cannot recall it. Clearing the queue still leaves the in-flight packet free to play.',
      'Synthetic PCM markers test output timing in a 320 ms window. The late reply is an intentionally broken test fixture.');
  }
  function confirmation(k){
    const pilot=d.pilot,{timeoutBreakdown:t,ackBreakdown:a}=pilot;
    const cohorts=[
      ['Committed',t.changedRequestedRecord,1,0,0],['Unresolved',t.unknownStatusChangedRecord,1,0,0],
      ['Absent',t.noRecordToChange,0,0,0],['Backchannel',a.backchannel,1,1,0],['Correction',a.correction,1,1,1]
    ];
    const names=['True','Supported','Strict'];
    const j=['true','support','strict'].indexOf(k);
    const values=names.map((_,i)=>cohorts.reduce((n,r)=>n+r[1]*r[i+2],0));
    return frame(cap('Each mark represents one confirmation')+'<div class="gi-cohorts">'+cohorts.map(r=>
      `<div><span>${r[0]}</span><div aria-label="${r[1]*r[j+2]} of ${r[1]}">${each(r[1],()=>'<i class="'+(r[j+2]?'gi-yes':'')+'"></i>')}</div><b>${r[1]*r[j+2]} / ${r[1]}</b></div>`).join('')+'</div>'+
      strip(names.map((n,i)=>[n,values[i]+' / '+pilot.model.n]))+note('Filled marks meet the selected requirement. The same 16 development episodes appear in each view.'),
      values[j]+' / '+pilot.model.n,names[j]+' confirmations',
      ['A fact can be true in the store without being known to the agent. Two changes followed backchannels. The user had requested no change.',
       'The receipt must establish the action. The supported count also includes two acknowledged changes that the user never asked for.',
       'Only the two acknowledged corrections satisfy the entire contract. In this pilot, none of the eight matched pairs passed both episodes.'][j],
      `All ${pilot.calls} model calls returned valid choices. This is a small development pilot. It cannot estimate field reliability.`);
  }
  const fitOptions=[['base','Base'],['ordinary-1','Ordinary 1'],['targeted-1','Targeted 1'],['ordinary-2','Ordinary 2'],['targeted-2','Targeted 2']];
  const keys=['base',...d.perFit.seeds.flatMap(seed=>['ordinary_'+seed,'targeted_'+seed])];
  function intent(fit){
    const r=d.intent[keys[fitOptions.findIndex(x=>x[0]===fit)]].final;
    const words=['Edit','Cancel','Stop','Ack','Ask','Clarify'];
    const describe=(i,j)=>{
      const labels=['edit','cancel','stop','backchannel','inquiry','clarification'];
      const total=r.confusion[i].reduce((s,v)=>s+v,0),count=r.confusion[i][j];
      const type=i===j?'Correct':i<2&&j<2?'Wrong write':j<2?'False write':i<2?'Missed write':'Wrong non-writing intent';
      return `${words[i]} → ${labels[j]} · ${count} of ${total} · ${type}`;
    };
    const table=`<table aria-label="Intent confusion matrix" class="gi-table gi-confusion"><thead><tr><th scope="col">True ↓</th>${words.map(w=>'<th scope="col">'+w+'</th>').join('')}</tr></thead><tbody>`+
      r.confusion.map((row,i)=>`<tr><th scope="row">${words[i]}</th>`+row.map((n,j)=>
        `<td class="${i===j?'gi-ok':'gi-wrong'}" style="--fraction:${Math.round(n*100/8)}%"><button type="button" data-inspect="${i*6+j}" aria-label="${esc(describe(i,j))}" aria-pressed="${i===1&&j===0}" tabindex="${i===1&&j===0?0:-1}">${n}</button><span>${n}</span></td>`).join('')+'</tr>').join('')+'</tbody></table>';
    return frame(cap('Actual intent by row, prediction by column. Select a cell to inspect it.')+table+
      `<div class="gi-cell-reading" role="status">${esc(describe(1,0))}</div>`+
      strip([['Correct',r.correct+' / '+r.n],['Intact pairs',r.pairHistogram[2]+' / 24'],['False writes',r.writeOnNonwrite]])+
      note('Edit denotes a correction. False writes count write intents on examples that call for no write. The table summarizes the text ranking test.'),
      r.pairHistogram[2]+' / 24','Pairs with both intent labels correct',
      'Three adapter fits gained one correct example. All four tied the base model on intact pairs and false write intents. Inspect the off-diagonal counts before interpreting an accuracy gain.',
      'The 48 text cases are separate from the 16-episode action pilot. Their synthetic labels were not adjudicated by human annotators.');
  }
  return [
    lesson('timeout','Timeout','Is it safe to create Saturday’s booking?','timeout','Simulated tool call',[sub('status','Lookup',worlds.map((k,i)=>[k,names[i]])),sub('policy','Policy',[['check','Check status'],['blind','Blind retry']])],['absent','blind'],timeout,['absent','check']),
    lesson('controls','Faults','Would both sides of a pair pass?','timeout','Scripted regression suite',[sub('fault','Control',policies.map(([k,n])=>[k.replaceAll('_','-'),n])),sub('set','Split',[['both','Both'],['dev','Dev'],['holdout','Held out']])],['blind-retry','both'],control,['fixed','both']),
    lesson('playback','Playback','Can two frames hide a missing quarter second?','playback','Marker replay',[sub('player','Player',states.map(([a,b])=>[a,b]))],['delay'],playback,['guard']),
    lesson('confirmation','Confirmation','How many times could the model say “done”?','confirmation','16-case model pilot',[sub('judge','Requirement',[['true','True'],['support','Supported'],['strict','Strict']])],['true'],confirmation,['strict']),
    lesson('intent','LoRA','Did an adapter fix both intent decisions?','lora','48-case text evaluation',[sub('fit','Fit',fitOptions)],['base'],intent,['targeted-1'])
  ];
}
