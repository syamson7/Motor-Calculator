const $=id=>document.getElementById(id),PI=Math.PI,f=(x,d=2)=>(+x.toFixed(d)).toString();
const gcd=(a,b)=>b?gcd(b,a%b):a;
const F=[['P','Output power (W)'],['n','Speed (rpm)'],['T','Torque (Nm)'],['V','DC voltage (V)']];
const S=[['type','Rotor',['Inrunner','Outrunner']],['conn','Connection',['Star','Delta']],['combo','Slots / poles',['Auto','6/4','9/6','9/8','12/8','12/10','12/14','18/16','24/22','36/32','36/42']],['cool','Cooling',['Natural','Fan','Liquid']],['mag','Magnet',['NdFeB N35','NdFeB N42','SmCo','Ferrite']]];
$('in').innerHTML=F.map(([k,l])=>`<label>${l}<input id="${k}" type="number" min="0" step="any"></label>`).join('');

function winding(Q,P){const p=P/2,y=Math.max(1,Math.floor(Q/P));let x=0,z=0,c=0;
for(let k=0;k<Q;k++){const s=Math.floor(((k*p*360/Q)%360+1e-6)/60);if(s==0||s==3){const t=(k*p*2*PI/Q),g=s?-1:1;x+=g*Math.cos(t);z+=g*Math.sin(t);c++}}
const kd=Math.hypot(x,z)/c,kp=Math.abs(Math.sin(p*PI*y/Q));return{y,kd,kp,kw:kd*kp}}

function run(){
let [P,n,T,V]=F.map(([k])=>parseFloat($(k).value)||0);const w=[],r=[],row=(a,b,c)=>r.push(`<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`),head=t=>r.push(`<tr><td colspan="3"><h2>${t}</h2></td></tr>`);
if(!P&&!T){$('out').innerHTML='<p class="w">Enter power or torque to size the motor. Speed and voltage alone do not fix its size.</p>';return}
if(!n){if(P&&T)n=P*60/(2*PI*T);else{n=3000;w.push('Speed assumed: 3000 rpm because no speed was given and it cannot be worked out from power and torque. It is a common BLDC rating. Confirm with the customer.')}}
const om=2*PI*n/60;
if(!P)P=T*om;else if(!T)T=P/om;else if(Math.abs(P-T*om)/P>.05)w.push(`Power, speed and torque disagree. T × ω = ${f(T*om,0)} W. Torque and speed are used.`),P=T*om;
if(!V){V=P<100?12:P<500?24:P<1500?48:P<5000?72:P<15000?96:320;w.push(`Voltage assumed: ${V} V. This is the usual supply voltage class for this power. Confirm with the customer.`)}
const eta=P<100?.75:P<750?.82:P<5000?.87:.91,I=P/(eta*V);
const rec={type:n>3000?['Inrunner','Why: above 3000 rpm the rotor is better inside the stator: lower inertia, easier to hold the magnets at speed, better cooling. Outrunner may still suit a fan or direct drive.']:['Outrunner','Why: at 3000 rpm or less an outrunner gives more torque for the same size, which suits direct drive. Choose inrunner for a gearbox or tight cooling.'],conn:['Star','Why: star has no circulating current and gives more torque per amp. Use delta only if star needs too few turns.'],combo:[n>6000?'6/4':n>3000?'12/8':n>800?'12/10':n>300?'24/22':'36/42','Why: chosen from your speed. Higher speed uses fewer poles to keep frequency and iron loss low. Lower speed uses more poles for torque density.'],cool:[P<500?'Natural':P<5000?'Fan':'Liquid','Why: chosen from power. Higher power makes more heat than natural convection can remove. Duty cycle and enclosure can change this.'],mag:[P<500?'NdFeB N35':'NdFeB N42','Why: N35 is the cost-effective choice at low power. N42 gives more flux at higher power. Use SmCo or a high-temperature grade in hot environments.']};
const lb={type:'Rotor',conn:'Connection',combo:'Slots/poles',cool:'Cooling',mag:'Magnet'};for(const k in rec)w.push(`Assumed ${lb[k]}: ${rec[k][0]}. ${rec[k][1]}`);w.push('Slot and pole options can be compared in the Winding factor tab.');
const c=rec.combo[0];
const[Q,Pn]=c.split('/').map(Number),W=winding(Q,Pn),fe=Pn*n/120,star=true,out=rec.type[0]=='Outrunner',ci=['Natural','Fan','Liquid'].indexOf(rec.cool[0]),mi=['NdFeB N35','NdFeB N42','SmCo','Ferrite'].indexOf(rec.mag[0]);
const trv=[15,25,45][ci]*1000*(mi==3?.45:1),J=[5,7,10][ci],lam=1,a=1;
const D=Math.cbrt(4*T/(PI*trv*lam)),L=lam*D,g=D<.08?.0005:.0008,Br=[1.2,1.3,1.05,.4][mi],hm=g*(mi==3?8:4),Bg=Br*hm/(hm+1.05*1.1*g);
const flux=2*(4/PI)*Bg*Math.sin(.85*PI/2)*D*L/Pn,kc=star?2.339:1.35;
const Nt=.9*V/(kc*4.44*fe*W.kw*flux),Nc=Math.max(1,Math.round(Nt*a/(Q/3))),N=Q/3*Nc/a,E=kc*4.44*fe*W.kw*flux*N,Ke=E/om,n0=V/Ke*60/(2*PI);
const Iph=I*(star?Math.sqrt(2/3):.471),Ac=Iph/(a*J),str=Math.max(1,Math.ceil(Ac/(PI*.16))),d=Math.sqrt(4*Ac/(PI*str));
const phi=.85*Bg*PI*D*L/Pn,tw=Bg*PI*D/(Q*1.5*.95),yk=phi/(2*L*1.3*.95);
const Do=out?D-2*g:D/.58,Di=out?.45*Do:D,hs=(Do-Di)/2-yk;
const As=(out?PI*((Do/2)**2-(Di/2+yk)**2):PI*((Do/2-yk)**2-(D/2)**2))/Q-tw*hs,fill=2*Nc*str*PI*d*d/4/(As*1e6);
const mlt=2*L+2.6*PI*D*W.y/Q,R=2.2e-8*N*mlt/(a*Ac*1e-6),Pcu=3*Iph**2*R,est=P/(P+Pcu+.04*P);
const mm=x=>f(x*1000,1)+' mm';
head('Requirement');
row('Power',f(P,0)+' W','P = T × ω');row('Speed',f(n,0)+' rpm','ω = 2πn/60 = '+f(om,1)+' rad/s');row('Torque',f(T,3)+' Nm','T = P/ω');row('DC current',f(I)+' A',`I = P/(ηV). η = ${eta} is assumed: small motors lose a larger share of their power`);
head('Slots, poles and winding');
row('Slots / poles',c,`Cogging periods per turn = LCM = ${Q*Pn/gcd(Q,Pn)}`);row('Electrical frequency',f(fe,1)+' Hz','f = poles × n / 120');row('Coil span',W.y+' slot(s)','y = floor(Q/poles), double layer');
row('Winding factor',f(W.kw,3),`kw = kd ${f(W.kd,3)} × kp ${f(W.kp,3)}`);
head('Sizing and magnetics');
row(out?'Air-gap diameter':'Stator bore',mm(D),`D = ∛(4T/(π·TRV·λ)), TRV = ${trv/1000} kNm/m³`);row('Stack length',mm(L),'L = λD');row('Stator outer diameter',mm(Do),out?'D − 2g':'D / 0.58');
row('Air gap / magnet thickness',mm(g)+' / '+mm(hm),'starting values');row('Air-gap flux density',f(Bg)+' T','Bg = Br·hm/(hm + μr·kc·g)');row('Flux per pole (fundamental)',f(flux*1000,3)+' mWb','φ = 2·B1·D·L/poles');
row('Tooth width / yoke',mm(tw)+' / '+mm(yk),'tooth 1.5 T, yoke 1.3 T');
head('Winding and performance');
row('Turns per coil',Nc,`Nph = 0.9V/(${kc}·4.44·f·kw·φ) = ${f(Nt,1)}`);row('Series turns per phase',f(N,1),'Nph = (Q/3)·Nc/a');row('Ke = Kt',f(Ke,4),'Ke = E/ω (V·s/rad = Nm/A)');row('No-load speed',f(n0,0)+' rpm','n0 = V/Ke');
row('Phase rms current',f(Iph)+' A',star?'I·√(2/3)':'0.471·I');row('Wire',`${str} × ${f(d)} mm`,`A = Iph/(a·J), J = ${J} A/mm²`);row('Slot fill (copper)',f(fill*100,0)+' %','2·Nc·strand area / slot area');
row('Phase resistance (100 °C)',f(R*1000,1)+' mΩ','R = ρ·Nph·MLT/(a·A)');row('Copper loss',f(Pcu,1)+' W','3·Iph²·R');row('Estimated efficiency',f(est*100,1)+' %','P/(P + Pcu + 4% of P for other losses)');
if(Q%(3*gcd(Q,Pn/2)))w.push('This slot/pole pair cannot make a balanced 3-phase winding.');
if(n0<1.05*n)w.push('No-load speed leaves too little margin over rated speed. Reduce turns or raise voltage.');
if(n0>1.3*n)w.push('No-load speed is far above rated speed, because turns are whole numbers. Change connection, parallel paths or stack length.');
if(fill>.45)w.push('Slot fill is above 45%. Enlarge the motor or improve cooling.');
if(hs<=0||As<=0)w.push('No room for slots with these proportions.');
if(fe>400)w.push('Above 400 Hz: use 0.2 mm laminations and check iron loss.');
if(gcd(Q,Pn)==1)w.push('This combination has unbalanced radial pull. Check noise and bearings.');
const gq=gcd(Q,Pn/2),amax=(Q/(3*gq))%2?gq:2*gq;if(amax%a)w.push(`Parallel paths must divide ${amax} for this winding.`);
$('out').innerHTML=w.map(x=>`<p class="w">${x}</p>`).join('')+`<div class="x"><table>${r.join('')}</table></div><p>Preliminary estimate for a surface-magnet motor. Verify with FEA and a prototype.</p>`}

const GO=[0,1,5,3,18,7,2,11,16,12,17,10,19,20,21,22,23,24,25],GH={0:'1. No-load speed',3:'2. Output power and efficiency',2:'3. Torque',16:'4. Current',10:'5. Back-EMF',21:'6. RMS, line-to-line and peak-to-peak'};
const Qf=[['No-load speed from back-EMF (rpm)',['Supply voltage V','Measured back-EMF V (line to line)','Speed at measurement rpm'],(v,e,n)=>v*n/e,'n0 = V × n / E'],['No-load speed from Ke (rpm)',['Supply voltage V','Ke V·s/rad'],(v,k)=>30*v/(PI*k),'n0 = 30V/(π·Ke)'],['Torque (Nm)',['Power W','Speed rpm'],(p,n)=>p/(n*PI/30),'P/ω'],['Output power (W)',['Torque Nm','Speed rpm'],(t,n)=>t*n*PI/30,'T·ω'],['Kt (Nm/A)',['KV rpm/V'],k=>30/(PI*k),'60/(2π·KV)'],['No-load speed (rpm)',['Voltage V','KV rpm/V'],(v,k)=>v*k,'V·KV'],['Electrical frequency (Hz)',['Poles','Speed rpm'],(p,n)=>p*n/120,'poles·n/120'],['Efficiency (%)',['Output W','DC volts','DC amps'],(o,v,i)=>100*o/(v*i),'Pout/(V·I)'],['Stall current (A)',['Voltage V','Line resistance Ω'],(v,r)=>v/r,'V/R'],['Input power (W)',['DC volts','DC amps'],(v,i)=>v*i,'V·I'],['Ke (V·s/rad)',['Back-EMF V','Speed rpm'],(e,n)=>e/(n*PI/30),'E/ω'],['Torque from current (Nm)',['Kt Nm/A','Current A'],(k,i)=>k*i,'Kt·I'],['Phase rms current, star (A)',['DC current A'],i=>i*Math.sqrt(2/3),'I·√(2/3)'],['Wire area (mm²)',['Current A','Current density A/mm²'],(i,j)=>i/j,'I/J'],['Phase resistance at 20 °C (Ω)',['Wire length m','Wire area mm²'],(l,a)=>.0172*l/a,'ρl/A, copper'],['Copper loss, 3 phases (W)',['Phase rms A','Phase resistance Ω'],(i,r)=>3*i*i*r,'3·I²·R']];
Qf.push(['DC current (A)',['Power W','Efficiency 0 to 1','Voltage V'],(p,e,v)=>p/(e*v),'I = P/(ηV)'],['Phase rms current, delta (A)',['DC current A'],i=>.471*i,'0.471 × I'],['Output power from V, I, η (W)',['DC volts','DC amps','Efficiency 0 to 1'],(v,i,e)=>v*i*e,'P = V·I·η'],['Back-EMF from Ke (V)',['Ke V·s/rad','Speed rpm'],(k,n)=>k*n*PI/30,'E = Ke·ω'],['Back-EMF from KV (V)',['KV rpm/V','Speed rpm'],(k,n)=>n/k,'E = n/KV'],['RMS from peak',['Peak value'],x=>x/Math.SQRT2,'Vrms = Vpk/√2'],['Peak-to-peak from RMS',['RMS value'],x=>2*Math.SQRT2*x,'Vpp = 2√2 × Vrms'],['RMS from peak-to-peak',['Peak-to-peak value'],x=>x/(2*Math.SQRT2),'Vrms = Vpp/(2√2)'],['Line-to-line from phase, star',['Phase value'],x=>x*Math.sqrt(3),'V_LL = √3 × V_ph'],['Phase from line-to-line, star',['Line-to-line value'],x=>x/Math.sqrt(3),'V_ph = V_LL/√3']);
$('quick').innerHTML='<h1 style="margin-top:30px">Quick formulas</h1>'+GO.map(i=>{const q=Qf[i];return `${GH[i]?`<h1 style="margin-top:26px">${GH[i]}</h1>`:''}<h2>${q[0]}</h2><p>${q[3]}</p><div class="g">${q[1].map(l=>`<label>${l}<input type="number" data-q="${i}"></label>`).join('')}<label>Result<input id="r${i}" readonly></label></div>`}).join('');
$('quick').oninput=e=>{const i=e.target.dataset.q;if(i==null)return;const v=[...document.querySelectorAll(`[data-q="${i}"]`)].map(x=>parseFloat(x.value)),y=Qf[i][2](...v);$('r'+i).value=isFinite(y)?f(y,4):''};

const N=[['1. Capture requirements','Power or torque, speed, supply voltage, duty cycle, peak torque and duration, ambient temperature, size and weight limits, cooling, cost. Size on continuous (rms) torque, then check peak.'],
['2. Motor type','Inrunner: better cooling, low inertia, suits high speed and gearboxes. Outrunner: more torque for the size, suits fans, drones and direct drive. Surface magnets are simple; interior magnets allow field weakening.'],
['3. Connection','Star is the usual choice: no circulating current and more torque per amp. Delta gives about 1.73 times the speed for the same turns, useful when low turn counts limit you, but triplen harmonics can circulate.'],
['4. Slot and pole combination','Slots must allow a balanced 3-phase winding. More poles shorten the yoke and end turns but raise frequency and iron loss. A higher LCM of slots and poles generally lowers cogging. GCD of 1 causes unbalanced radial pull.'],
['5. Winding factor','kw = kd × kp. kd accounts for coil EMFs not being in phase, kp for coil span differing from a pole pitch. Aim for 0.86 or higher. 12/10 and 12/14 give 0.933; 12/8 and 9/6 give 0.866.'],
['6. Materials','Lamination: 0.35 mm silicon steel to about 400 Hz, 0.2 mm above. Magnet: N-grade NdFeB for strength, SH or UH grades for heat, SmCo for very high temperature, ferrite for low cost. Wire: class F or H enamel. Shaft: EN8 or EN24; stainless for corrosion.'],
['7. Analysing the output','Check current density against cooling, slot fill below about 45%, no-load speed 5–30% above rated, tooth and yoke flux below saturation, efficiency against the target, and magnet demagnetisation at peak current and temperature. If it fails, change length, turns, wire or cooling and recalculate.']];
$('notes').innerHTML=N.map(([t,b])=>`<details><summary>${t}</summary><p>${b}</p></details>`).join('');

const info={type:N[1][1],conn:N[2][1],combo:N[3][1]+' '+N[4][1],cool:'Natural cooling is simple and sealed but limits current density to about 5 A/mm². A fan allows about 7 and a smaller motor. Liquid allows about 10 but adds a pump, seals and cost.',mag:N[5][1]};
const tbl='<div class="x"><table><tr><td>Slots / poles</td><td>Winding factor</td><td>Cogging periods per turn</td></tr>'+S[2][2].slice(1).map(c=>{const[q,p]=c.split('/').map(Number);return`<tr><td>${c}</td><td>${f(winding(q,p).kw,3)}</td><td>${q*p/gcd(q,p)}</td></tr>`}).join('')+'</table></div>';
$('steps').innerHTML='';void S.map(([k,l,o],i)=>`<h2>${i+1}. ${l}</h2>${k=='combo'?tbl:''}<p class="w" id="r_${k}">Enter power or torque to get a recommendation.</p><label>Your choice<select id="${k}"><option value="">Choose after reading</option>${o.filter(x=>x!='Auto').map(x=>`<option>${x}</option>`).join('')}</select></label>`).join('');
$('steps').oninput=run;
$('wind').innerHTML='<h2>Winding factor</h2><div class="g"><label>Slots<input id="wq" type="number" value="12"></label><label>Poles<input id="wp" type="number" value="10"></label><label>Layers<select id="wl"><option value="2">Double</option><option value="1">Single</option></select></label><label>Coil span in slots (blank = auto)<input id="wy" type="number"></label></div><div id="wo" aria-live="polite"></div>';
function wcalc(){const Q=+$('wq').value,P=+$('wp').value,L=+$('wl').value,bad=m=>$('wo').innerHTML=`<p class="w">${m}</p>`;
if(!Number.isInteger(Q)||Q<3||Q>200||!Number.isInteger(P)||P<2||P>200||P%2)return bad('Enter 3 to 200 slots and an even number of poles from 2 to 200.');
const p=P/2,y=+$('wy').value||Math.max(1,Math.floor(Q/P));
if(!Number.isInteger(y)||y<1||y>=Q)return bad('Coil span must be a whole number smaller than the slot count.');
if(L==1&&(Q%2||y%2==0))return bad('This tool handles single layer only with an even slot count and an odd coil span.');
const coils=[];for(let k=0;k<Q;k+=L==1?2:1){const s=Math.floor((((k*p*360/Q)%360)+1e-6)/60);coils.push({k,l:'AcBaCb'[s]})}
const sum=(ph,v)=>{let x=0,z=0,c=0;for(const o of coils)if(o.l.toUpperCase()==ph){const g=o.l==ph?1:-1,t=v*o.k*p*2*PI/Q;x+=g*Math.cos(t);z+=g*Math.sin(t);c++}return{m:Math.hypot(x,z),a:Math.atan2(z,x),c}};
const A=sum('A',1),B=sum('B',1),C=sum('C',1),sep=(a,b)=>Math.abs(Math.cos(a.a-b.a)+.5)<.001;
if(!A.c||A.c!=B.c||A.c!=C.c||A.m<.001||Math.abs(A.m-B.m)>.001||Math.abs(A.m-C.m)>.001||!sep(A,B)||!sep(A,C))return bad('These numbers do not give a balanced 3-phase winding.');
const k=v=>{const d=sum('A',v).m/A.c,s=Math.abs(Math.sin(v*p*PI*y/Q));return{d,s,w:d*s}},one=k(1),slot=Array.from({length:Q},()=>[]);
for(const o of coils){slot[o.k].push(o.l);slot[(o.k+y)%Q].push(o.l==o.l.toUpperCase()?o.l.toLowerCase():o.l.toUpperCase())}
const tr=(a,b)=>`<tr><td>${a}</td><td>${b}</td></tr>`;
$('wo').innerHTML='<div class="x"><table>'+tr('Fundamental winding factor kw',f(one.w,4))+tr('Distribution factor kd',f(one.d,4))+tr('Pitch factor kp',f(one.s,4))+tr('Coil span used',y)+tr('Slots per pole per phase q',f(Q/(3*P),4))+tr('Cogging periods per turn (LCM)',Q*P/gcd(Q,P))+tr('GCD of slots and poles',gcd(Q,P))+'</table></div><h2>Harmonics</h2><div class="x"><table>'+[5,7,11,13].map(v=>tr('Harmonic '+v,f(k(v).w,4))).join('')+'</table></div><h2>Slot layout</h2><p>Capital letters are one current direction, small letters the return.</p><div class="x"><table>'+slot.map((s,i)=>tr('Slot '+(i+1),s.join(' '))).join('')+'</table></div>'}
$('wind').oninput=wcalc;wcalc();
const DF=`Air gap|Radial clearance between the rotor magnets and the stator teeth, in mm. A smaller gap gives more flux but is harder to manufacture.
Air-gap diameter / stator bore|Diameter at the air gap (D). For an inrunner it is the stator bore, for an outrunner the gap diameter. It sets the motor size.
Air-gap flux density (Bg)|Magnetic flux density in the air gap, in tesla. It depends on the magnet strength, magnet thickness and air gap.
Angular speed (ω)|Speed in rad/s. ω = 2πn/60.
Back-EMF|Voltage generated in the windings by the rotating magnets. It rises in proportion to speed.
Balanced 3-phase winding|A winding where the three phases have equal EMF and are 120 electrical degrees apart. Unbalanced layouts are rejected.
Cogging periods per turn|The LCM of slots and poles: the number of cogging torque cycles in one mechanical revolution. Higher is smoother.
Coil span (coil pitch)|Distance between the two sides of a coil, counted in slots. 1 means a coil around a single tooth.
Cooling|Natural, fan or liquid. It sets the torque per volume (TRV) and the allowed current density.
Copper loss|Heat produced in the windings by current: 3 × I² × R, in W.
Current density (J)|Current per mm² of copper, in A/mm². The calculator uses 5, 7 and 10 for natural, fan and liquid cooling.
DC bus current|Current drawn from the supply: I = P/(ηV).
DC voltage|Supply voltage at the controller input, in V.
Delta connection|Phases joined end to end in a triangle. Line voltage equals phase voltage.
Distribution factor (kd)|Loss in EMF because the coils of one phase are not in phase. It is the phasor sum of the coil EMFs divided by their plain sum.
Double layer|Two coil sides in every slot, so there is one coil per slot.
Single layer|One coil side in every slot, so there are half as many coils as slots.
Efficiency|Output power divided by input power.
Estimated efficiency|P / (P + copper loss + 4% of P for iron, friction and switching losses).
Electrical frequency|Frequency of the phase currents: f = poles × n / 120, in Hz.
Electrical degrees|Mechanical degrees multiplied by the number of pole pairs. One pole pair is 360 electrical degrees.
Flux per pole|Fundamental flux passing through one pole, in mWb: 2·B1·D·L/poles.
Fundamental|The first harmonic, which produces most of the useful torque.
GCD of slots and poles|Greatest common divisor. It is the number of repeating sections of the winding. 1 gives unbalanced radial force.
Harmonic winding factor|The winding factor at the 5th, 7th, 11th and 13th harmonics. Lower values mean less unwanted harmonic EMF.
Inrunner|Rotor inside the stator. Better cooling and lower inertia.
Outrunner|Rotor outside the stator. More torque for the same size.
Ke|Back-EMF constant in V·s/rad: Ke = E/ω.
Kt|Torque constant in Nm/A. In SI units it equals Ke.
KV|No-load rpm per volt: KV = 30/(π·Kt).
Layers|Single or double layer winding.
Magnet grade|The magnet material, such as NdFeB N35 or N42, SmCo or ferrite. Br is its remanent flux density.
Magnet thickness|Magnet height in the flux direction. The calculator uses 4 times the air gap, 8 times for ferrite.
Mean turn length (MLT)|Average length of one winding turn including end turns. It is used for resistance.
No-load speed|Speed with no load: n0 = V/Ke. Turns are sized so it is roughly 10% above rated speed.
Operating speed|Rated speed under load, in rpm. This is the speed you enter.
Output power|Mechanical power at the shaft: P = T × ω, in W.
Input power|Electrical power from the supply: V × I.
Parallel paths (a)|Number of parallel circuits in each phase. More paths mean fewer turns in series and more current capacity.
Phase rms current|Rms current in one phase. For star it is I × √(2/3), for delta about 0.471 × I.
Phase resistance|Resistance of one phase at 100 °C, in mΩ.
Pitch factor (kp)|Reduction because the coil span differs from the pole pitch: kp = abs(sin(p·π·y/Q)), where y is the coil span in slots.
Poles|Number of magnet poles, north and south counted separately. It is always even.
Pole pairs (p)|Poles divided by 2.
Series turns per phase|Turns of one phase in series: (Q/3) × turns per coil / parallel paths.
Slot fill|Share of slot area taken by copper, in %. About 45% or less is practical for round wire.
Slot layout|Table of which phase sits in each slot. Capital letters are one current direction, small letters the return.
Slot and pole combination|Number of stator slots (Q) and rotor poles. It sets the winding factor, cogging and frequency.
Slots (Q)|Number of stator slots. It must allow a balanced 3-phase winding.
Slots per pole per phase (q)|q = Q / (3 × poles). A fraction means a fractional-slot winding.
Stack length|Axial length of the lamination stack, L = λ × D.
Stack length / bore ratio (λ)|Stack length divided by bore diameter. 1 is a balanced starting point.
Star connection|One end of each phase joined at a common point. Line voltage is √3 times phase voltage.
Stator outer diameter|Outside diameter of the stator laminations.
Tooth width|Width of a stator tooth, sized for about 1.5 T.
Yoke thickness|Thickness of the stator iron behind the slots, sized for about 1.3 T.
Torque|Turning force at the shaft in Nm: T = P/ω.
Torque per rotor volume (TRV)|Torque produced per unit rotor volume, in kNm/m³. It sizes the motor: 15, 25 and 45 for natural, fan and liquid cooling.
Turns per coil|Number of wire turns in one coil.
Winding factor (kw)|How effectively the winding links the magnet flux: kw = kd × kp. Closer to 1 is better.
Wire|Strands in parallel × strand diameter, sized from phase current and current density.`.split('\n').map(l=>l.split('|'));
DF.sort((a,b)=>a[0].localeCompare(b[0]));
$('defs').innerHTML='<h2>Definitions</h2><label>Search<input id="ds" type="search" placeholder="Search a term, e.g. winding, torque, slot"></label><div id="dl"></div>';
function dshow(){const q=$('ds').value.trim().toLowerCase(),m=DF.filter(d=>!q||(d[0]+' '+d[1]).toLowerCase().includes(q));$('dl').innerHTML=m.length?m.map(d=>`<details><summary>${d[0]}</summary><p>${d[1]}</p></details>`).join(''):'<p class="w">No matching term.</p>';if(q&&m.length<6)document.querySelectorAll('#dl details').forEach(e=>e.open=true)}
$('ds').oninput=dshow;dshow();
function group(box,names,pick){box.innerHTML=names.map((x,i)=>`<button aria-pressed="${!i}">${x}</button>`).join(' ');[...box.children].forEach((b,i)=>b.onclick=()=>{[...box.children].forEach(c=>c.setAttribute('aria-pressed',c==b));pick(i)})}
group($('tabs'),['Calculator','Winding factor'],i=>['calc','wind'].forEach((id,j)=>$(id).hidden=i!=j));
const sec=['Electrical','Mechanical','Electronics','Testing'];
group($('nav'),sec,i=>{$('elec').hidden=i>0;$('other').hidden=!i;$('other').innerHTML=`<h1>${sec[i]}</h1><p>Not built yet. The electrical section comes first.</p>`});
$('in').oninput=run;run();
