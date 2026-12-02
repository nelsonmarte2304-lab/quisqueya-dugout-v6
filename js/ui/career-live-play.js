const infieldBases={home:[50,88],first:[76,65],second:[50,44],third:[24,65]};
const defenderPoints={LF:[21,28],CF:[50,18],RF:[79,28],SS:[32,42], '2B':[68,42],
  '3B':[19,56],'1B':[81,56],P:[50,61],C:[66,83]};
const byNumber={1:'P',2:'C',3:'1B',4:'2B',5:'3B',6:'SS',7:'LF',8:'CF',9:'RF'};
const stoppedBy=new Set(['PITCH_RESOLVED','BALL_IN_PLAY','HALF_STARTED','HALF_FINISHED','MATCH_FINISHED','RUNNER_EVENT',
  'CAREER_INTENTIONAL_WALK','CAREER_PLAYER_SUBSTITUTED','PITCHER_CHANGED','CAREER_MOUND_VISIT']);
const caughtInAir=new Set(['FLY_OUT','LINE_OUT','LINE_DOUBLE_PLAY','SAC_FLY','INFIELD_FLY']);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const pointOn=(from,to,amount)=>from.map((value,i)=>value+(to[i]-value)*amount);

export function describeBattedPlay(events,index){
  const event=events[index],following=[];
  for(let i=index+1;i<events.length&&!stoppedBy.has(events[i].type);i++)following.push(events[i]);
  return {event,runs:following.filter(next=>next.type==='RUN_SCORED'),following};
}

function throwPaths(following,start,landedRole){
  const defense=following.find(event=>event.type==='DEFENSIVE_PLAY');
  const notation=defense?.notation?.match(/([1-9](?:-[1-9])+)/)?.[1];
  if(notation){
    const roles=notation.split('-').map(value=>byNumber[value]);
    const bases=defense.retired?.map(out=>out.base).filter(base=>Object.hasOwn(infieldBases,base))??[];
    let from=start;
    return roles.slice(1).flatMap((role,index)=>{
      const destination=infieldBases[bases[index]]??defenderPoints[role];
      const sameFielder=index===0&&(landedRole??roles[0])===role;
      const path=[from,destination];
      from=destination;
      return sameFielder?[]:[path];
    });
  }
  const retired=following.find(event=>event.type==='RUNNER_RETIRED'&&event.reason==='OUT_ON_THROW_AFTER_HIT');
  return retired&&infieldBases[retired.atBase]?[[start,infieldBases[retired.atBase]]]:[];
}

export function latestFieldPlay(events){
  const index=events.findLastIndex(event=>event.type==='BALL_IN_PLAY'&&event.contact);
  if(index<0)return null;
  const {event,following}=describeBattedPlay(events,index);
  const {contact,outcome}=event;
  const outfield={LEFT:'LF',CENTER:'CF',RIGHT:'RF'}[contact.sector]??'CF';
  const ground={LEFT:'3B',CENTER:'SS',RIGHT:'2B'}[contact.sector]??'SS';
  const caught=caughtInAir.has(outcome);
  const defense=following.find(event=>event.type==='DEFENSIVE_PLAY');
  const firstFielder=byNumber[defense?.notation?.match(/^(?:[A-Z]+\s*)?([1-9])/)?.[1]];
  const onGround=contact.trajectory==='GROUND';
  const role=onGround?contact.careerGroundFielder?.position??firstFielder??ground
    :(outcome==='LINE_DOUBLE_PLAY'?firstFielder:null)??contact.careerOutfieldFielder?.position
      ??(outcome==='INFIELD_FLY'?'SS':firstFielder??outfield);
  const fieldingSpot=defenderPoints[role]??defenderPoints.CF;
  const homeRun=outcome==='HOME_RUN';
  const isHit=['SINGLE','DOUBLE','TRIPLE','HOME_RUN'].includes(outcome);
  const distance=Number.isFinite(contact.estimatedDistanceFt)?contact.estimatedDistanceFt:160;
  const farSpot={LEFT:[5,13],CENTER:[50,4],RIGHT:[95,13]}[contact.sector]??[50,4];
  const minimum=outcome==='SINGLE'?.45:outcome==='DOUBLE'?.68:.79;
  const end=homeRun?farSpot:contact.bunt?pointOn(infieldBases.home,fieldingSpot,.42)
    :caught||!isHit?fieldingSpot:pointOn(infieldBases.home,farSpot,clamp(distance/410,minimum,.96));
  const land=homeRun?'Fuera del parque':caught?'Capturada de aire':isHit||onGround?'Picó en el terreno':'Cayó sin captura';
  const throws=throwPaths(following,isHit||contact.bunt?end:fieldingSpot,role);
  const marker=onGround&&!homeRun?pointOn(infieldBases.home,end,contact.bunt?.65:.53):end;
  return {from:infieldBases.home,end,marker,shape:onGround?'GROUND':contact.trajectory,land,throws,homeRun,caught,
    inning:event.inning,half:event.half,batterUid:event.batterUid};
}

export function pitchLocation(pitch){
  if(!['IN_ZONE','OUT_ZONE'].includes(pitch?.actualZone))return null;
  const rolls=pitch.rolls??[];
  const unit=index=>Number.isFinite(rolls[index])?clamp(rolls[index],0,.999999):.5;
  if(pitch.actualZone==='IN_ZONE')return {x:32+unit(2)*36,y:26+unit(4)*48,inside:true};
  const side=Math.floor(unit(1)*4),along=12+unit(2)*76,depth=7+unit(4)*19;
  return [
    {x:depth,y:along},{x:100-depth,y:along},{x:along,y:depth*.72},{x:along,y:100-depth*.72}
  ].map(location=>({...location,inside:false}))[side];
}

export function paintLiveTrajectory(root){
  const canvas=root.querySelector?.('#live-trajectory');
  const context=canvas?.getContext('2d');
  if(!context)return;
  const play=JSON.parse(canvas.dataset.play);
  const x=value=>value*canvas.width/100,y=value=>value*canvas.height/100;
  const [sx,sy]=play.from,[ex,ey]=play.end;
  context.lineWidth=4;
  context.lineCap='round';
  context.setLineDash([10,8]);
  context.strokeStyle='#ffec9a';
  context.beginPath();
  context.moveTo(x(sx),y(sy));
  const height=play.shape==='GROUND'?0:play.shape==='LINE'?8:17;
  context.quadraticCurveTo(x((sx+ex)/2),y(Math.max(2,(sy+ey)/2-height)),x(ex),y(ey));
  context.stroke();
  context.setLineDash([]);
  context.strokeStyle='#9de8ff';
  for(const [from,to] of play.throws){
    const [ax,ay]=from,[bx,by]=to;
    context.beginPath();
    context.moveTo(x(ax),y(ay));
    context.lineTo(x(bx),y(by));
    context.stroke();
    const direction=Math.atan2(y(by-ay),x(bx-ax));
    context.beginPath();
    context.moveTo(x(bx)-12*Math.cos(direction-.5),y(by)-12*Math.sin(direction-.5));
    context.lineTo(x(bx),y(by));
    context.lineTo(x(bx)-12*Math.cos(direction+.5),y(by)-12*Math.sin(direction+.5));
    context.stroke();
  }
}
