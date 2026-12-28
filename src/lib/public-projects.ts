import links from '../data/links.json';

// Keep the landing page on the current repository. Pin every reproducible
// artifact to a release so that today's branch cannot change a published result.
function project(source:string,version:string,module:string,example:string,files:number,tests:number) {
  const blob=source+'/blob/'+version;
  const run='python3 -m '+module+' ';
  return {
    source,version,files,tests,
    release:source+'/releases/tag/'+version,
    zip:source+'/archive/refs/tags/'+version+'.zip',
    reproduction:blob+'/docs/reproduction.md',
    protocol:blob+'/docs/protocol.md',
    results:blob+'/results/README.md',
    replay:run+'reproduce --check results',
    example:run+'explain '+example
  };
}

export const projects={
  'voice-agents':project(links.github+'/voice-agent-reliability','v1.0.0','voice_agent_reliability','--pair 9',5,36),
  duplex:project(links.github+'/full-duplex-speech-lab','v1.0.0','duplex_speech_lab','--arrival-ms 200',12,30),
  fp8:project(links.repo,'v1.0.0','fp8_audio','--seconds 180',17,33),
  rsi:project(links.github+'/rsi-controls','v1.0.0','rsi_controls','--rule 0111',10,32)
} as const;
export type ProjectId=keyof typeof projects;
