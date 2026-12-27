import {mean,pct,delta,type readTable} from './rsi';

type Row = {label:string,value:number,display:string}
type Panel = {name:string,headline:string,rows:Row[],caption:string}
type Chart = {legend:string,panels:Panel[],limit:number,start:number,diverging?:boolean}
type Suite = {suite:string,means:Record<string,number>}

const rate=(label:string,value:number):Row=>({label,value,display:pct(value)});
const count=(label:string,value:number,n:number):Row=>({label,value:value/n,display:value+' / '+n});
const total=(labels:string[],row:(key:string)=>number)=>labels.reduce((a,k)=>a+row(k),0);

// Only presentation arithmetic over the published tables. The controls select saved comparisons.
export function chartFor(data:ReturnType<typeof readTable>):Chart{
  switch(data.note){
    case 'rsi-teacher':{
      const suites:Suite[]=data.suites;
      const panels=[['static','Static teacher'],['base','Untuned base'],['handwritten','Handmade puzzles']].map(([key,name])=>{
        const rows=suites.map(s=>{
          const value=s.means.updated-s.means[key];
          return {label:s.suite.replace('_IMG',' IMG'),value,display:delta(value)};
        });
        const gap=mean(rows.map(r=>r.value));
        return {name,headline:delta(gap,3)+' pp on average',rows,
          caption:'Updated teacher’s student minus the comparison in percentage points (pp). Each suite contributes 400 matched items. Bars run from −4 to +4 points.'};
      });
      return {legend:'Choose a baseline for the updated teacher’s student',panels,limit:.04,diverging:true,start:0};
    }
    case 'rsi-two-questions':{
      const n=data.groups;
      const panels=[['fixed','Fixed pair'],['commit','Choose both first'],['immediate','Immediate gain']].map(([key,name])=>{
        const d=data.paired_with_router_last[key],ci=data.recorded_intervals_95_pp[key];
        const [a,b]=ci.map((v:number)=>delta(v/100));
        return {name,headline:(d.wins-d.losses)+' more right answers out of '+n,
          rows:[count('Only interactive',d.wins,n),count('Only comparison',d.losses,n),count('Both correct',d.both_right,n),count('Both wrong',d.both_wrong,n)],
          caption:'Interactive with R last vs. '+name.toLowerCase()+'. The recorded 95% paired interval for the difference was '+a+' to '+b+' percentage points.'};
      });
      return {legend:'Which two-question policy should it beat?',panels,limit:1,start:0};
    }
    case 'rsi-fixed-editor':{
      const branches:Record<string,string>={first_A:'First A',first_B:'First B',edit_A:'Revise A',edit_B:'Cross-edit B',uninformative:'No information',no_value:'No decision value'};
      const d=data.handwritten;
      const n=total(Object.keys(branches),k=>d[k].blocks);
      const panels=[['cue_matches','Use cue','identical programs'],['ignore_matches','Ignore cue','identical programs'],['cue_same_reads','Read traces','identical read traces']].map(([key,name,unit])=>{
        const rows=Object.entries(branches).map(([k,label])=>count(label,d[k][key],d[k].blocks));
        const matches=total(Object.keys(branches),k=>d[k][key]);
        return {name,headline:matches+' of '+n+' '+unit,rows,caption:key==='cue_same_reads'?
          'Read traces compare the cue-following controller with the inherited editor. Candidate order can still differ.':
          'A match requires agreement on all three program fields. Each row uses the same 12 blocks. These are hand-coded comparisons.'};
      });
      return {legend:'What did the fixed editor reproduce?',panels,limit:1,start:0};
    }
    case 'rsi-memory':{
      const panels=Object.keys(data.retrieval).map(name=>{
        const a=data.retrieval[name];
        return {name,headline:a.route_correct+' of '+a.total+' tasks routed correctly',
          rows:[rate('Current task',a.real),rate('Independent task',a.donor),rate('Opposite task',a.opposite)],
          caption:'Test accuracy by source of calibration labels. Both classifiers are frozen. Only the choice between them changes.'};
      });
      return {legend:'How many labeled examples can the selector see?',panels,limit:1,start:panels.findIndex(p=>p.name==='4')};
    }
    case 'rsi-when-to-edit':{
      const panels=Object.keys(data.by_budget.first).map(name=>{
        const a=data.by_budget.first[name],b=data.fixed[name];
        return {name,headline:delta(a.feedback.acc-b.keep)+' pp vs. keeping the old answers',
          rows:[rate('Keep old answers',b.keep),rate('Tree ensemble',b.tree),rate('Tuned similarity',b.similarity),rate('Instructions only',a.direct.acc),rate('Independent draw',a.repeat.acc),rate('Labeled examples',a.feedback.acc),rate('Outcomes masked',a.masked.acc)],
          caption:'First-draw accuracy, averaged equally across three projects. '+(name==='2'?'Two observations were the planned comparison.':name==='0'?'The interface forces every rule to keep the old answer here.':'This budget was a diagnostic. The programs were written for two observations.')};
      });
      return {legend:'How many probes has the rule seen?',panels,limit:1,start:panels.findIndex(p=>p.name==='2')};
    }
    default:throw Error('Unexpected chart for '+data.note);
  }
}
