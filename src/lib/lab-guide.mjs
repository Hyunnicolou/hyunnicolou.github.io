// Public reading guide. Descriptive labels and teaching examples only.
export const report = '/notes/automated-factor-research/';
const plan='what-the-model-gets-to-decide', signal='loop-one--discover-a-signal',
  portfolio='loop-two--find-out-what-changes-in-a-portfolio', policy='loop-three--decide-which-question-earns-another-run',
  graph='where-the-three-loops-meet', reuse='when-is-a-new-task-old-work',
  recovery='what-survives-an-interruption', verify='evidence-the-planner-cannot-see';

const entry=(label,title,body,input,output,section,group='work')=>({label,title,body,input,output,section,group});
export const stations = {
  planner:entry('Planner','Research planner',
    'A language model reads a short history of development work. It proposes a question, predicts the direction of an effect and names an observation that would weaken its case.',
    'Prior evidence','A testable proposal',plan),
  admission:entry('Admission','Admission checks',
    'Does the cited evidence exist? Are the inputs compatible? If the same comparison has already run under the same conditions, the lab checks that the original accounts are still available.',
    'Proposed comparison','Queue it or reuse it',reuse),
  queue:entry('Scheduler','Task scheduler',
    'A plan becomes a graph of dependent jobs. Independent jobs can run together. The scheduler tracks cost and can slow intake when work piles up. A spending limit is optional.',
    'An admitted plan','Work ready to run',graph),
  retry:entry('Recovery','Worker recovery',
    'A worker has temporary ownership of a task. If that expires, a replacement can continue the task. The first worker can no longer overwrite the accepted result.',
    'An interrupted job','The same job, reassigned',recovery),
  proposed:entry('Model ideas','Model proposals',
    'A proposed mechanism gives the search a starting point. I keep the rationale beside the proposed calculation so that I can test the explanation as well as the score.',
    'A research hypothesis','Candidate calculations',signal),
  edit:entry('Variations','Local variations',
    'The lab can change part of an earlier candidate and keep its lineage. That lets me ask whether a nearby idea adds information or merely restates an old one.',
    'An earlier candidate','Related alternatives',signal),
  explore:entry('Exploration','Independent search',
    'I reserve room for ideas that do not descend from the planner’s shortlist. A modest candidate can be worth keeping if it behaves differently from its neighbors.',
    'Permitted inputs and operations','A separate set of ideas',signal),
  compiler:entry('Compiler','Shared computation',
    'Candidates share a typed representation. The compiler can reject incompatible operations and compute a common intermediate value once for several candidates.',
    'Candidate expressions','A dependency graph',signal),
  data:entry('Data clock','Time of observation',
    'The date an observation describes can differ from the date it became available. The evaluation must respect the information a decision could have used at the time.',
    'Dated observations','Eligible historical inputs',signal),
  screen:entry('Screen','Signal screening',
    'The first pass is inexpensive. Deeper checks concentrate on survivors. I keep diversity in view because two different formulas can rank the same stocks in nearly the same order.',
    'Candidates and historical inputs','Candidates for comparison',signal),
  audit:entry('Rejection audit','Reviewing a rejection',
    'A sample of rejected ideas goes through deeper checks. I can then ask what the early screen missed. An audit keeps its own record and leaves the original rejection intact.',
    'A sample of rejected ideas','Evidence about the screen',signal),
  reference:entry('Reference','Reference account',
    'I freeze the reference decision and replay an account through time. Cash, positions, costs and failed trades carry forward. A sale that fails today cannot fund a purchase tomorrow.',
    'The frozen reference','One simulated account history',portfolio),
  alternative:entry('Alternative','Alternative account',
    'The alternative changes the decision under study. It sees the same historical conditions as the reference but has to reconcile its own cash and positions.',
    'One proposed change','A second account history',portfolio),
  compare:entry('Comparison','Paired comparison',
    'Which orders changed? If the alternative loses less, could simply investing less explain the difference? I need both account histories before I can test that explanation.',
    'Both account histories','A difference to explain',portfolio),
  record:entry('Experiment record','Experiment record',
    'I connect the outcome to its original question. A failed job leaves a question open. A completed test that contradicts a prediction gives the planner evidence against it.',
    'An outcome and its context','A traceable observation',graph,'feedback'),
  memory:entry('Research memory','Research memory',
    'The library keeps observations, claims and research procedures separate. An observation stays on file even if later evidence overturns the claim it once supported.',
    'Development records','Evidence for and against a claim',policy,'feedback'),
  policy:entry('Research policy','Research policy',
    'The controller divides future effort between exploration and follow-up. When I compare two ways to allocate that effort, I want them to start with the same evidence and budget.',
    'Evidence and resource use','Priorities for the next question',policy,'feedback'),
  freeze:entry('Frozen request','Freeze the question',
    'For a separate check I fix the candidate and the question before releasing any fresh observations. An operator decides what is eligible for this handoff.',
    'A selected research question','A fixed request',verify,'check'),
  verify:entry('Independent check','Independent check',
    'A later date alone does not establish independence. A reviewer also needs evidence that the search could not have used those observations. Otherwise the result stays historical.',
    'Fixed request and separate data','An independent assessment',verify,'check'),
  verdict:entry('Private verdict','Private verdict',
    'The verifier keeps its own record. Its verdict cannot guide the next proposal. The lab has no authority to promote a strategy or send a live order.',
    'Verifier assessment','A private record for review',verify,'check')
};

export const introduction = {
  title:'How the lab learns',
  body:'One question can produce many candidates. I compare two simulated accounts to find out which decisions changed. The next question can draw on that history, while independent checks stay out of reach.',
  input:'A hypothesis about a signal',output:'Evidence for the next question',section:graph
};

// The highlighted groups are logical dependencies. Parallel branches share a step.
const step=(nodes,title,copy)=>({nodes:nodes.split(' '),title,copy});
export const tours = {
  experiment:{label:'New experiment',steps:[
    step('planner','Pose a question','Suppose a signal helps avoid losses. Could the same result come from holding more cash? I want both explanations on record before testing either.'),
    step('admission','Check the proposal','The proposal cites earlier work and defines a comparison. In this example the history contains no equivalent result, so the job can enter the queue.'),
    step('queue','Split the work','The scheduler separates tasks that can run together from tasks that have to wait for an earlier result.'),
    step('proposed edit explore','Search in parallel','The lab can draw on the model’s proposal, make variations on earlier ideas and explore independently. These routes give the screen different candidates to compare.'),
    step('compiler data','Prepare the inputs','The compiler shares repeated calculations. The data check determines what was knowable at each historical decision. Both constrain the next step.'),
    step('screen','Screen the candidates','Imagine the proposed signal survives the first pass. It now has to change an actual decision in a simulated account. A sample of rejected ideas is audited separately.'),
    step('reference alternative','Replay two accounts','The two accounts can run in parallel. Within each account, time runs forward. A blocked sale on Monday changes what the account can afford on Tuesday.'),
    step('compare','Test the explanation','If the alternative lost less, did it identify risk or simply take less of it? Compare the changed orders and ask what a similar reduction in exposure would explain.'),
    step('record memory','Preserve the answer','The lab records what happened under these conditions. Even an inconclusive comparison can rule out repeating the same test without a reason.'),
    step('policy planner','Choose the next test','The controller can give the next run to a competing explanation. A useful next question is what would distinguish risk information from a change in exposure.')
  ]},
  reuse:{label:'Reuse a result',steps:[
    step('planner','A familiar proposal','Imagine a new rationale attached to a portfolio comparison that the lab has already completed. Comparing the full text of the plans would miss the duplicate.'),
    step('admission','Compare the decisions','The lab checks the decision, reference, data and evaluation conditions. It also verifies that the old result still exists. Here all of them match.'),
    step('memory','Skip the queue','An existing comparison can answer the question. The planner gets the earlier evidence without commissioning two more account replays.'),
    step('policy planner','Count new evidence','In one engineering review, 40 tasks covered 38 distinct comparisons. Eleven tasks reused results from earlier work. Both within-batch repeats were among those eleven.')
  ]},
  recovery:{label:'Recover a task',steps:[
    step('queue','A worker starts a job','A task has an identity that survives its worker. The worker claims it temporarily and must keep that claim current.'),
    step('retry','The worker disappears','Suppose the worker stops responding before it finishes. The lab treats this as an interruption. It has learned nothing yet about the signal.'),
    step('queue','Reassign the same task','A replacement can take over. A late answer from the first worker cannot replace the accepted result. In one recovery check, five interrupted tasks finished under their original identities.'),
    step('record','Commit the outcome','A second interruption can happen after the job finishes. The lab saves a pending delivery with the result, so a missing acknowledgement leaves something it can retry.'),
    step('memory','Acknowledge once','The retry carries the original event identity. The library can recognize a delivery it already accepted and avoid treating it as a second observation.')
  ]},
  validation:{label:'Verify a claim',steps:[
    step('record','Close the search','Development comparisons guide the search. To ask a separate question about generalization, I first choose the candidate and fix the question.'),
    step('freeze','Hand off a fixed request','An operator passes the frozen question to a separate verifier. The planner has no access to the private evaluation outcomes.'),
    step('verify','Check the data history','A later period may already have influenced the search. Without evidence that the observations were unavailable, I cannot call the result independent.'),
    step('verdict','Keep the verdict separate','The assessment stops here. Feeding it back to the planner would let the next proposal adapt to the test. This path has no connection to live orders.')
  ]}
};
