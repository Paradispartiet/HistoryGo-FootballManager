import {localCapacity,capacityArrival,capacityDistance} from "./football-matchday-local-capacity.js";
// V8: coordinated local target allocation, not independent ball attraction.
// Explicit simulation policy, not historic positional data. Duties constrain
// the candidate space; only actual motion/receipt can establish control.
const finite=Number.isFinite;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function allocateLocalOrganization(config,current,carrierId,presserId,transition=null,adaptation=null){
 const m=config?.organization;
 if(config?.organizationPolicy!=="complementary_targets_v1"||!m||
   !finite(m.spacing)||m.spacing<3||m.spacing>8||
   !finite(m.supportDepth)||m.supportDepth<4||m.supportDepth>12||
   !finite(m.coverDepth)||m.coverDepth<3||m.coverDepth>10||
   !finite(m.shiftLimit)||m.shiftLimit<0||m.shiftLimit>12)return null;
 const carrier=current.find(p=>p.id===carrierId);
 if(!carrier)return null;
 const ball=carrier.at,side=carrier.side,dir=side==="for"?1:-1;
 const point=(x,y)=>({x:clamp(x,0,config.width),y:clamp(y,0,config.length)});
 const goalSide=dir,spacing=m.spacing;
 const order=(a,b)=>a.id.localeCompare(b.id);
 const attack=current.filter(p=>p.side===side).sort(order);
 const defend=current.filter(p=>p.side!==side).sort(order);
 const used={for:[],against:[]},targets=[],unallocated=[];
 const reorganization=config.fullMatchPolicy==="audited_half_prefix_v1";
 const relocated=[];let pressSupport=null;
 const reserve=(p,target,duty,slot)=>{
   targets.push({id:p.id,side:p.side,duty,from:p.at,target,slot});
   used[p.side].push(target);
 };
 const free=(p,target)=>used[p.side].every(q=>dist(q,target)>=spacing-1e-8);
 const fixed=(p,duty,slot,target=p.at)=>{
   if(!free(p,target))return false;
   reserve(p,target,duty,slot);return true;
 };
 // When an advanced keeper no longer has the ball, choose a bounded
 // goalward target even if the existing keeper position is uncontested.
 // Positions remain continuous and the normal capacity solver moves him.
 const recoverKeeper=p=>{
   if(!reorganization||adaptation?.keeperShapeRecovery!==true||config.keeperRecoveryPolicy!=="bounded_goalward_recovery_v1"||
     !p.isKeeper||p.id===carrierId)return false;
   const goal=p.side==="for"?0:config.length;
   if(Math.abs(p.at.y-goal)<=16.5)return false;
   const retreat=[spacing,spacing*1.5].flatMap(r=>Array.from({length:24},(_,i)=>
     point(p.at.x+r*Math.cos(i*Math.PI/12),p.at.y+r*Math.sin(i*Math.PI/12))))
     .filter(q=>free(p,q)&&dist(p.at,q)<=spacing*1.5+1e-8&&Math.abs(q.y-goal)<Math.abs(p.at.y-goal)-1e-8);
   retreat.sort((a,b)=>Math.abs(a.y-goal)-Math.abs(b.y-goal)||Math.abs(a.x-config.width/2)-Math.abs(b.x-config.width/2)||a.x-b.x||a.y-b.y);
   if(!retreat.length)return false;
   reserve(p,retreat[0],"keeper","keeper_shape_recovery");
   relocated.push(p.id);return true;
 };
 // The carrier, keeper and anchored rest defenders are not displaced by
 // a teammate's greedy assignment. A conflicting initial fixed shape is
 // outside this policy's evidence; fail closed instead of inventing space.
 const supportActor=reorganization&&adaptation?.carrierId===carrierId?attack.filter(p=>p.id!==carrierId&&!p.isKeeper&&p.attackDuty==="hold").sort((a,b)=>dist(a.at,ball)-dist(b.at,ball)||order(a,b))[0]:null;
 const anchors=attack.filter(p=>p!==supportActor&&(p.id===carrierId||p.isKeeper||p.attackDuty==="hold"));
 if(reorganization)anchors.sort((a,b)=>(a.id===carrierId?0:a.isKeeper?1:2)-(b.id===carrierId?0:b.isKeeper?1:2)||order(a,b));
 for(const p of anchors){
   const duty=p.id===carrierId?"carrier":p.isKeeper?"keeper":"hold";
   const slot=p.id===carrierId?"ball":p.isKeeper?"keeper":"anchor";
   if(recoverKeeper(p)||fixed(p,duty,slot))continue;
   if(!reorganization||!["hold","keeper"].includes(duty))return null;
   // V45: possession can be recovered next to the keeper. Preserve
   // the carrier's position and allow a short, goal-side keeper target
   // inside the penalty area. This is an intended movement, not a snap.
   if(duty==="keeper"){
     const goalY=p.side==="for"?0:config.length,inward=p.side==="for"?1:-1;
     const candidates=[spacing/2,spacing,spacing*1.5].flatMap(r=>
       Array.from({length:24},(_,i)=>point(p.at.x+r*Math.cos(i*Math.PI/12),p.at.y+r*Math.sin(i*Math.PI/12))))
       .filter(q=>dist(p.at,q)<=spacing*1.5+1e-8&&free(p,q)&&
         Math.abs(q.x-config.width/2)<=20.16&&Math.abs(q.y-goalY)<=16.5&&
         inward*(q.y-ball.y)<=0);
     candidates.sort((a,b)=>dist(a,p.at)-dist(b,p.at)||Math.abs(a.x-config.width/2)-Math.abs(b.x-config.width/2)||a.x-b.x||a.y-b.y);
     // V81: a keeper who has advanced with the ball may be far
     // outside the box when a teammate regains possession. A target
     // inside the box may be unreachable within this local step.
     // Preserve the exact start and choose a bounded goalward retreat.
     if(!candidates.length&&config.keeperRecoveryPolicy==="bounded_goalward_recovery_v1"&&
       Math.abs(p.at.y-goalY)>16.5){
       const retreat=[spacing/2,spacing,spacing*1.5].flatMap(r=>
         Array.from({length:24},(_,i)=>point(p.at.x+r*Math.cos(i*Math.PI/12),p.at.y+r*Math.sin(i*Math.PI/12))))
         .filter(q=>dist(p.at,q)<=spacing*1.5+1e-8&&free(p,q)&&
           Math.abs(q.y-goalY)<Math.abs(p.at.y-goalY)-1e-8&&inward*(q.y-ball.y)<=0);
       retreat.sort((a,b)=>dist(a,p.at)-dist(b,p.at)||Math.abs(a.y-goalY)-Math.abs(b.y-goalY)||
         Math.abs(a.x-config.width/2)-Math.abs(b.x-config.width/2)||a.x-b.x||a.y-b.y);
       if(retreat.length){
         reserve(p,retreat[0],"keeper","keeper_goalward_recovery");
         relocated.push(p.id);continue;
       }
     }
     // V116: a keeper may be within penalty-area depth but outside its
     // width after a ground possession. If the legal box is beyond the
     // existing reach bound, move goal-side and inward without snapping.
     if(!candidates.length&&adaptation?.keeperShapeRecovery===true&&
       config.keeperRecoveryPolicy==="bounded_goalward_recovery_v1"&&
       Math.abs(p.at.y-goalY)<=16.5&&Math.abs(p.at.x-config.width/2)>20.16){
       const inwardRecovery=[spacing/2,spacing,spacing*1.5].flatMap(r=>
         Array.from({length:24},(_,i)=>point(p.at.x+r*Math.cos(i*Math.PI/12),p.at.y+r*Math.sin(i*Math.PI/12))))
         .filter(q=>dist(p.at,q)<=spacing*1.5+1e-8&&free(p,q)&&
           Math.abs(q.x-config.width/2)<Math.abs(p.at.x-config.width/2)-1e-8&&
           Math.abs(q.y-goalY)<=Math.abs(p.at.y-goalY)+1e-8&&inward*(q.y-ball.y)<=0);
       inwardRecovery.sort((a,b)=>dist(a,p.at)-dist(b,p.at)||Math.abs(a.x-config.width/2)-Math.abs(b.x-config.width/2)||a.x-b.x||a.y-b.y);
       if(inwardRecovery.length){
         reserve(p,inwardRecovery[0],"keeper","keeper_lateral_recovery");
         relocated.push(p.id);continue;
       }
     }
     if(!candidates.length)return null;
     reserve(p,candidates[0],"keeper","keeper_reorganization");
     relocated.push(p.id);continue;
   }
   // A hold duty anchors a player's area, not an immutable coordinate.
   // Resolve overlap with a bounded nearby support point. Preserve the
   // actual start position; capacity paths own the subsequent movement.
   const cells=[spacing,spacing*2,spacing*3].flatMap(r=>
     Array.from({length:16},(_,i)=>point(p.at.x+r*Math.cos(i*Math.PI/8),p.at.y+r*Math.sin(i*Math.PI/8))));
   const candidates=cells.filter(q=>dist(p.at,q)<=spacing*3+1e-8&&free(p,q));
   candidates.sort((a,b)=>dist(a,p.at)-dist(b,p.at)||Math.abs(a.x-p.at.x)-Math.abs(b.x-p.at.x)||a.x-b.x||a.y-b.y);
   if(!candidates.length)return null;
   reserve(p,candidates[0],"hold","anchor_reorganization");
   relocated.push(p.id);
 }
 if(supportActor){
   const rivals=defend.filter(p=>(adaptation.rivalIds??[adaptation.rivalId]).includes(p.id));
   const cells=[spacing*1.5,spacing*2].flatMap(r=>Array.from({length:16},(_,i)=>point(ball.x+r*Math.cos(i*Math.PI/8),ball.y+r*Math.sin(i*Math.PI/8))))
     .filter(q=>free(supportActor,q)&&dist(q,ball)>=spacing&&rivals.every(rival=>dist(q,rival.at)>dist(q,ball)));
   cells.sort((a,b)=>dist(supportActor.at,a)-dist(supportActor.at,b)||a.x-b.x||a.y-b.y);
   if(cells.length){reserve(supportActor,cells[0],"hold","pressure_support");pressSupport={id:supportActor.id,rivalId:adaptation.rivalId,count:adaptation.count,...(adaptation.rivalIds?{rivalIds:[...adaptation.rivalIds]}:{})};}
   else if(!fixed(supportActor,"hold","anchor"))return null;
 }
 for(const p of defend.filter(p=>p.isKeeper)){
   if(!recoverKeeper(p)&&!fixed(p,"keeper","keeper"))return null;
 }
 let presser=defend.find(p=>p.id===presserId&&!p.isKeeper);
 let coverId=null,triangle=null;
 const auditCue=reorganization&&adaptation?.keeperShapeRecovery===true&&adaptation?.defenceTriangle===true&&
   adaptation?.pressTriggerRequired===true&&adaptation?.pressShapeAudit===true?adaptation.collectivePressCue:null;
 const readiness=auditCue?{basis:"observed_press_readiness_not_contact",sourceDetailId:"v2_collective_trigger",
   cue:{...auditCue},reason:transition?"transition_priority":"keeper_spacing",firstArrival:null,screenCount:0,outletCount:0,
   geometryCount:0,reachablePairCount:0}:null;
 // Fotballboka: first defender, cover and third defender. A screen
 // may become first defender only if both complementary screens are
 // reachable from the same observed frame. Never override transition
 // or an existing presser. No future pass or awarded ball contact.
 if(reorganization&&adaptation?.keeperShapeRecovery===true&&adaptation?.defenceTriangle===true&&!transition&&
   (adaptation.pressTriggerRequired!==true||adaptation.collectivePressCue)&&
   defend.length>0&&free(defend[0],ball)){
   const reach=(p,q)=>{const c=localCapacity(config,p.id);return c?capacityArrival(c,dist(p.at,q)):Infinity;};
   const screens=defend.filter(p=>!p.isKeeper&&p.defendDuty==="screen"&&dir*(p.at.y-ball.y)>=0);
   const firsts=presser?[presser]:screens;
   const outlets=attack.filter(p=>p.id!==carrierId&&!p.isKeeper&&dir*(p.at.y-ball.y)>=spacing&&
     Math.abs(p.at.x-ball.x)>=spacing&&dist(p.at,ball)<=24);
   const choices=[];
   if(readiness){
     const arrival=Math.min(...firsts.map(p=>reach(p,ball)));
     Object.assign(readiness,{firstArrival:finite(arrival)?arrival:null,screenCount:screens.length,outletCount:outlets.length,
       reason:!firsts.length?"no_first_defender":!finite(arrival)||arrival>2?"first_too_far":!outlets.length?"no_outlet":"no_legal_geometry"});
   }
   for(const first of firsts){
     const a1=reach(first,ball);
     if(!finite(a1)||a1>2)continue;
     for(const outlet of outlets){
       const d=dist(ball,outlet.at),sign=Math.sign(outlet.at.x-ball.x);
       const along=Math.min(d*.5,spacing*1.5);
       if(along<spacing)continue;
       const third=point(ball.x+(outlet.at.x-ball.x)*along/d,ball.y+(outlet.at.y-ball.y)*along/d);
       const second=point(ball.x-sign*spacing,ball.y+dir*m.coverDepth);
       if(dir*(third.y-ball.y)<spacing*.5||dir*(second.y-ball.y)<spacing||
         sign*(third.x-ball.x)<spacing*.5||sign*(second.x-ball.x)>-spacing+1e-8||
         dist(third,ball)<spacing-1e-8||dist(second,ball)<spacing-1e-8||
         dist(second,third)<spacing-1e-8||!free(first,second)||!free(first,third))continue;
       if(readiness){readiness.geometryCount++;readiness.reason="cover_not_ready";}
       for(const p2 of screens)for(const p3 of screens){
         if(p2===p3||p2===first||p3===first)continue;
         const a2=reach(p2,second),a3=reach(p3,third);
         if(!finite(a2)||!finite(a3)||Math.max(a2,a3)>Math.min(2.5,a1+.5))continue;
         if(readiness)readiness.reachablePairCount++;
         choices.push({first,outlet,p2,p3,second,third,a1,a2,a3,d});
       }
     }
   }
   // Prefer the observed return outlet in the triggered variant, but only
   // among tuples that already satisfy all capacity and spacing gates.
   const returnId=adaptation.pressTriggerRequired===true?adaptation.collectivePressCue?.passerId:null;
   choices.sort((a,b)=>(returnId?Number(b.outlet.id===returnId)-Number(a.outlet.id===returnId):0)||
     Math.max(a.a1,a.a2,a.a3)-Math.max(b.a1,b.a2,b.a3)||
     a.a1+a.a2+a.a3-b.a1-b.a2-b.a3||a.d-b.d||order(a.first,b.first)||order(a.outlet,b.outlet)||order(a.p2,b.p2)||order(a.p3,b.p3));
   if(choices.length){
     const q=choices[0];
     if(readiness)readiness.reason="ready";
     presser=q.first;presserId=q.first.id;
     reserve(q.first,ball,"press","first_pressure");
     reserve(q.p2,q.second,"screen","triangle_cover");
     reserve(q.p3,q.third,"screen","triangle_outlet_screen");
     coverId=q.p2.id;
     triangle={basis:"observed_1f_2f_3f_targets_not_contact",sourceDetailId:"cover",ball:{...ball},outlet:{id:q.outlet.id,point:{...q.outlet.at}},
       first:{id:q.first.id,arrival:q.a1},second:{id:q.p2.id,arrival:q.a2},third:{id:q.p3.id,arrival:q.a3},...(adaptation.pressTriggerRequired===true?{pressTrigger:{...adaptation.collectivePressCue,returnOutlet:q.outlet.id===returnId}}:{})};
   }
 }
 if(presser&&!triangle&&!fixed(presser,"press","first_pressure",point(ball.x,ball.y))){
   // V68: the keeper's reserved target can overlap the nominal press
   // destination. Preserve that target and choose the closest legal
   // pressure approach; the ordinary contact solver still owns tackles.
   if(!reorganization)return null;
   const keeper=defend.find(p=>p.isKeeper);
   if(!keeper||dist(targets.find(q=>q.id===keeper.id).target,ball)>=spacing-1e-8)return null;
   const cells=[spacing/2,spacing,spacing*1.5].flatMap(r=>
     Array.from({length:32},(_,i)=>point(ball.x+r*Math.cos(i*Math.PI/16),ball.y+r*Math.sin(i*Math.PI/16))));
   const candidates=cells.filter(q=>dist(q,ball)<=spacing*1.5+1e-8&&free(presser,q));
   candidates.sort((a,b)=>dist(a,ball)-dist(b,ball)||dist(a,presser.at)-dist(b,presser.at)||a.x-b.x||a.y-b.y);
   if(!candidates.length)return null;
   reserve(presser,candidates[0],"press","keeper_clearance_pressure");
   relocated.push(presser.id);
 }
 // Cover must remain goal-side of the ball and separated from the presser.
 // Allocate one eligible screen/secondary presser; retain other screen
 // duties for the remainder. No extra player or double assignment.
 const coverCandidates=defend.filter(p=>!p.isKeeper&&p.id!==presserId&&(!transition||p.id===transition.coverId))
   .sort((a,b)=>dist(a.at,point(ball.x,ball.y+goalSide*m.coverDepth))-
     dist(b.at,point(ball.x,ball.y+goalSide*m.coverDepth))||order(a,b));
 if(presser&&!triangle){
   for(const p of coverCandidates){
     const slots=[0,-spacing,spacing,-2*spacing,2*spacing].map(dx=>point(ball.x+dx,ball.y+dir*m.coverDepth))
       .filter(q=>dir*(q.y-ball.y)>=Math.min(spacing,m.coverDepth)-1e-8&&free(p,q));
     slots.sort((a,b)=>dist(a,p.at)-dist(b,p.at)||a.x-b.x);
     if(slots.length){reserve(p,slots[0],"screen","cover");coverId=p.id;break;}
   }
 }
 // V104: a goal-side screen protects the observed shooting corridor
 // rather than following the carrier from behind. Only a reachable,
 // separated destination is reserved; the ordinary motion/contact
 // solver still determines whether the defender actually gets there.
 let boxScreen=null;
 if(reorganization&&adaptation?.keeperShapeRecovery===true&&adaptation?.boxScreenRecovery===true&&!transition&&!triangle){
   const goal={x:config.width/2,y:dir===1?config.length:0},d=dist(ball,goal);
   if(d<=25&&dir*(goal.y-ball.y)>=spacing+1){
     const options=[];
     for(const p of defend.filter(p=>!p.isKeeper&&p.id!==presserId&&p.id!==coverId&&p.defendDuty==="screen"&&dir*(p.at.y-ball.y)>=spacing*.5)){
       const cap=localCapacity(config,p.id);if(!cap)continue;
       for(const advance of [spacing,spacing*1.5]){
         if(advance>=d-1)continue;
         const q=point(ball.x+(goal.x-ball.x)*advance/d,ball.y+(goal.y-ball.y)*advance/d);
         const travel=dist(p.at,q),arrival=capacityArrival(cap,travel);
         if(dir*(q.y-ball.y)<spacing*.75||!free(p,q)||travel<.25||!finite(arrival)||arrival>1.5)continue;
         options.push({p,q,travel,arrival,advance});
       }
     }
     options.sort((a,b)=>a.arrival-b.arrival||a.advance-b.advance||order(a.p,b.p));
     if(options.length){
       const {p,q,travel,arrival,advance}=options[0];
       reserve(p,q,"screen","box_shot_screen");relocated.push(p.id);
       boxScreen={basis:"observed_goal_side_screen_target_not_contact",id:p.id,ball:{...ball},goal,travel,arrival,advance};
     }
   }
 }
 // V107: diagnostic only. Offer a bounded goal-side screen-pair
 // proposal when a cue is not ready. Never reserve these destinations:
 // full-match trials of active preparation did not reliably complete.
 let pressPreparation=null;
 if(reorganization&&adaptation?.keeperShapeRecovery===true&&adaptation?.defenceTriangle===true&&
   readiness&&!transition&&!triangle&&!boxScreen){
   const eligible=defend.filter(p=>!p.isKeeper&&p.id!==presserId&&p.id!==coverId&&p.defendDuty==="screen"&&
     dir*(p.at.y-ball.y)>=0&&dist(p.at,ball)<=24);
   const plans=[];
   // The nearer screen prepares on the ball side; a second retains
   // greater depth. Both must be feasible from the same observed frame.
   for(const sign of [-1,1]){
     const near=point(ball.x+sign*spacing,ball.y+dir*spacing);
     const deep=point(ball.x-sign*spacing,ball.y+dir*(spacing+m.coverDepth));
     if(dir*(near.y-ball.y)<spacing||dir*(deep.y-near.y)<m.coverDepth-1e-8||
       dist(near,deep)<spacing||dist(near,ball)<spacing||!free(defend[0],near)||!free(defend[0],deep))continue;
     const stage=(p,q)=>{
       const c=localCapacity(config,p.id),d=dist(p.at,q);
       if(!c||d<.25||dist(p.at,ball)<dist(q,ball)-1e-8)return null;
       const step=Math.min(d,spacing,capacityDistance(c,2));
       if(step<.25)return null;
       const target=point(p.at.x+(q.x-p.at.x)*step/d,p.at.y+(q.y-p.at.y)*step/d);
       if(dir*(target.y-ball.y)<0||dist(target,ball)<spacing-1e-8||!free(p,target))return null;
       return {p,target,arrival:capacityArrival(c,step),remaining:dist(target,q),destination:q};
     };
     for(const p of eligible)for(const q of eligible){
       if(p===q)continue;
       const first=stage(p,near),second=stage(q,deep);
       if(!first||!second||dist(first.target,second.target)<spacing-1e-8||dir*(second.target.y-first.target.y)<spacing*.5)continue;
       plans.push({first,second});
     }
   }
   plans.sort((a,b)=>a.first.remaining+a.second.remaining-b.first.remaining-b.second.remaining||
     a.first.arrival+a.second.arrival-b.first.arrival-b.second.arrival||
     order(a.first.p,b.first.p)||order(a.second.p,b.second.p)||a.first.target.x-b.first.target.x);
   if(plans.length){
     const {first,second}=plans[0];
     pressPreparation={basis:"proposed_goal_side_screen_pair_not_executed",ball:{...ball},
       near:{id:first.p.id,from:{...first.p.at},target:first.target,arrival:first.arrival,destination:first.destination},
       depth:{id:second.p.id,from:{...second.p.at},target:second.target,arrival:second.arrival,destination:second.destination}};
   }
 }
 // Candidate sets maintain width, depth and angled backwards support.
 // Rank by displacement plus a small cost for swapping natural sides.
 // A joint reservation table means one chosen target constrains all others.
 function allocate(p,duty,slot,candidates){
   const unique=candidates.filter((q,i,a)=>a.findIndex(v=>dist(q,v)<1e-8)===i)
     .filter(q=>free(p,q));
   // Explicit side preference, never an invented speed/skill modifier.
   const score=q=>dist(q,p.at)+(((p.at.x-config.width/2)*(q.x-config.width/2)<0)?spacing:0);
   unique.sort((a,b)=>score(a)-score(b)||a.x-b.x||a.y-b.y);
   if(unique.length){reserve(p,unique[0],duty,slot);return true;}
   if(free(p,p.at)){reserve(p,p.at,duty,"unallocated_hold");unallocated.push(p.id);return true;}
   // V42: a screen's original narrow grid can be exhausted near the
   // touchline or by preceding reservations. Expand only the failed
   // screen's search, not the spacing rule or actual coordinates.
   if(reorganization&&duty==="screen"){
     const nearby=[spacing,spacing*2,spacing*3].flatMap(r=>Array.from({length:24},(_,i)=>
       point(p.at.x+r*Math.cos(i*Math.PI/12),p.at.y+r*Math.sin(i*Math.PI/12))))
       .filter(q=>dist(q,p.at)<=spacing*3+1e-8&&free(p,q));
     // Prefer goal-side movement, then minimal displacement. The
     // selected target is still reached through the shared capacity path.
     nearby.sort((a,b)=>Math.max(0,dir*(p.at.y-a.y))-Math.max(0,dir*(p.at.y-b.y))||
       score(a)-score(b)||a.x-b.x||a.y-b.y);
     if(nearby.length){reserve(p,nearby[0],duty,"screen_reorganization");relocated.push(p.id);return true;}
     // A mass recovery race can leave an entire defensive line clustered
     // near the corner. Keep the same separation and actual start points,
     // but permit a wider recovery destination if the local grid is full.
     if(adaptation?.keeperShapeRecovery===true){
       const wider=[spacing*4,spacing*5].flatMap(r=>Array.from({length:48},(_,i)=>
         point(p.at.x+r*Math.cos(i*Math.PI/24),p.at.y+r*Math.sin(i*Math.PI/24))))
         .filter(q=>dist(q,p.at)<=spacing*5+1e-8&&free(p,q));
       wider.sort((a,b)=>Math.max(0,dir*(p.at.y-a.y))-Math.max(0,dir*(p.at.y-b.y))||
         score(a)-score(b)||a.x-b.x||a.y-b.y);
       if(wider.length){reserve(p,wider[0],duty,"screen_crowd_recovery");relocated.push(p.id);return true;}
     }
   }
   return false;
 }
 const offsets=[-2,-1,1,2].map(k=>k*spacing);
 // Reserve width before support so a support player cannot occupy the
 // only available touchline outlet. Depth and rest occupy distinct rows.
 for(const duty of ["rest","width","depth","support"]){
   for(const p of attack.filter(p=>p.id!==carrierId&&!p.isKeeper&&p.attackDuty===duty)){
     let cells=[];
     if(duty==="rest")cells=offsets.map(dx=>point(ball.x+dx,ball.y-dir*(m.supportDepth+spacing*2)));
     if(duty==="width")cells=[5,config.width-5].flatMap(x=>[-spacing,0,spacing].map(dy=>point(x,ball.y+dir*(spacing+dy))));
     if(duty==="depth")cells=[-2,-1,0,1,2].map(k=>point(ball.x+k*spacing,ball.y+dir*(m.supportDepth+spacing)));
     if(duty==="support")cells=offsets.flatMap(dx=>[m.supportDepth,m.supportDepth+spacing].map(dy=>point(ball.x+dx,ball.y-dir*dy)));
     // A clipped endpoint is not a depth/rest outlet if it no longer
     // satisfies the required direction, or angled support if no angle.
     cells=cells.filter(q=>duty==="depth"?dir*(q.y-ball.y)>=spacing:
       duty==="support"||duty==="rest"?dir*(ball.y-q.y)>=spacing&&Math.abs(q.x-ball.x)>=spacing/2:true);
     if(!allocate(p,duty,duty,cells))return null;
   }
 }
 // Remaining defenders shift as a line around their existing positions.
 // Keep goal-side screens where possible and preserve separation.
 for(const p of defend.filter(p=>!p.isKeeper&&p.id!==presserId&&p.id!==coverId&&p.id!==boxScreen?.id&&p.id!==triangle?.third.id)){
   const shift=clamp((ball.x-config.width/2)*.45,-m.shiftLimit,m.shiftLimit);
   const y=transition?.choice==="fall"?clamp(dir===1?Math.max(p.at.y,ball.y+config.transition.fallDepth):Math.min(p.at.y,ball.y-config.transition.fallDepth),0,config.length):
     clamp(p.at.y+clamp((ball.y-p.at.y)*.18,-5,5),0,config.length);
   const candidates=[0,-spacing,spacing,-2*spacing,2*spacing].flatMap(dx=>
     [0,dir*spacing].map(dy=>point(p.at.x+shift+dx,y+dy)));
   if(!allocate(p,"screen",transition?.choice==="fall"?"recovery_depth":"screen",candidates))return null;
 }
 // V109: after ordinary allocation inspect a jointly feasible pair.
 // Active trials failed match completion; never replace existing targets.
 let compactPair=null;
 if(reorganization&&adaptation?.keeperShapeRecovery===true&&adaptation?.pressShapeAudit===true&&adaptation?.preCuePreparationAudit===true&&adaptation?.defenceTriangle===true&&
   adaptation?.pressTriggerRequired===true&&!adaptation.collectivePressCue&&!transition&&!triangle&&!boxScreen&&
   ball.y>=config.length/3&&ball.y<=config.length*2/3){
   const screens=defend.filter(p=>!p.isKeeper&&p.defendDuty==="screen"&&dir*(p.at.y-ball.y)>=0&&
     dist(p.at,ball)<=24&&targets.some(t=>t.id===p.id&&t.slot==="screen"));
   const pairs=[];
   const candidate=(p,dest)=>{
     const base=targets.find(t=>t.id===p.id),c=localCapacity(config,p.id),d=dist(p.at,dest);
     if(!c||d<.25||dist(base.target,dest)<=.25)return null;
     const step=Math.min(d,spacing/2,capacityDistance(c,2));
     if(step<.25)return null;
     const target=point(p.at.x+(dest.x-p.at.x)*step/d,p.at.y+(dest.y-p.at.y)*step/d);
     const gain=dist(base.target,dest)-dist(target,dest);
     if(gain<.5||dir*(target.y-ball.y)<0||dist(target,ball)<spacing-1e-8)return null;
     return {p,base,target,gain,destination:dest,remaining:dist(target,dest),arrival:capacityArrival(c,step)};
   };
   for(const sign of [-1,1]){
     const near=point(ball.x+sign*spacing*.5,ball.y+dir*spacing);
     const deep=point(ball.x-sign*spacing,ball.y+dir*(spacing+m.coverDepth));
     for(const p of screens)for(const q of screens){
       if(p===q)continue;
       const a=candidate(p,near),b=candidate(q,deep);
       if(!a||!b||dist(a.target,b.target)<spacing-1e-8||dir*(b.target.y-a.target.y)<spacing*.5)continue;
       if(targets.some(t=>t.side!==side&&t.id!==p.id&&t.id!==q.id&&
         (dist(t.target,a.target)<spacing-1e-8||dist(t.target,b.target)<spacing-1e-8)))continue;
       pairs.push({a,b});
     }
   }
   pairs.sort((u,v)=>v.a.gain+v.b.gain-u.a.gain-u.b.gain||u.a.arrival+u.b.arrival-v.a.arrival-v.b.arrival||
     order(u.a.p,v.a.p)||order(u.b.p,v.b.p));
   if(pairs.length){
     const {a,b}=pairs[0];
     const witness=item=>({id:item.p.id,from:{...item.p.at},ordinaryTarget:{...item.base.target},proposedTarget:item.target,destination:item.destination,remaining:item.remaining,arrival:item.arrival,gain:item.gain});
     compactPair={basis:"proposed_bounded_pre_cue_screen_pair_not_executed",near:witness(a),depth:witness(b),ball:{...ball}};
   }
 }
 if(targets.length!==current.length)return null;
 return {basis:"simulated_complementary_local_targets_not_tracking",side,carrierId,
   presserId:presser?.id??null,coverId,spacing,unallocated,targets,...(reorganization?{relocated}: {}),...(pressSupport?{pressSupport}:{}),...(boxScreen?{boxScreen}:{}),...(triangle?{defenceTriangle:triangle}:{}),...(compactPair?{compactPair}:{}),...(readiness?{pressReadiness:{...readiness,...(pressPreparation?{proposal:pressPreparation}:{})}}:{})};
}
