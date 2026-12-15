import {APPROVED_ORBITAL_VARIANT,type OrbitalVariant} from './orbitalPose';
import {useContext} from 'react';
import {EngineVisualContext} from './EngineVisualContext';
import {engines,stateLabels} from './metadata';
import {lazy,Suspense,useEffect,useRef,useState,type CSSProperties} from 'react';
import {useAppearance} from './Appearance';
import {useAppLanguage} from '../../../contexts/AppLanguageContext';
const CoreScene=lazy(()=>import('./CoreScene'));
const orbitalProposal=import.meta.env?.DEV&&import.meta.env.VITE_CYBERSAFE_ORBITAL_PREVIEW==='1';
export const palette:Record<string,string[]>={core:['#06485f','#00d4e6','#4060b0'],neon:['#e341e8','#593eff','#00e7f1'],terminal:['#164a2b','#49d77f','#102e1e'],aurora:['#79e4d0','#8278ff','#ed8fbf'],belbete:['#351320','#b15d72','#c5a48a'],glass:['#186682','#7dcddd','#3c698f'],tactical:['#24483c','#8fc2a4','#233333'],light:['#266a87','#6daed5','#a7cbbf']};
export function DashboardAtmosphere() {
  const { p, animate, gpu, effects } = useAppearance();
  const colors = palette[p.theme];
  const motion = animate && gpu && effects.glow ? p.movement : undefined;
  return (
    <div
      className="dashboard-atmosphere"
      data-motion={motion}
      style={{ "--dashboard-light": colors[1], "--dashboard-depth": colors[2] } as CSSProperties}
      aria-hidden="true"
    />
  );
}
// Adapted from Magic UI Orbiting Circles (MIT). Same child angles/radius transform;
// plain CSS replaces Tailwind. Reduced motion is controlled by the lab shell.
export function OrbitingCore({intensity=1}:{intensity?:number}){const states=useContext(EngineVisualContext);return <div className="orbiting-core" role="img" aria-label={engines.map(e=>`${e.name}: ${stateLabels[states[e.id]]}`).join('; ')}><img src="./brand/symbol.png" alt=""/><div className="orbital-path"/>{engines.map((e,i)=><span className={`orbit-node engine-node-${states[e.id].toLowerCase()}`} key={e.id} style={{'--angle':`${i*90}deg`,'--speed':`${30/Math.max(.2,intensity)}s`} as CSSProperties}>{e.symbol}</span>)}</div>}
export function BrandScene({small=false,states}:{small?:boolean;states:Record<string,import('../model').VisualState>}){const{text}=useAppLanguage();const[variant,setVariant]=useState<OrbitalVariant>(APPROVED_ORBITAL_VARIANT);const{gpu,animate,effects,visualNotice,dismissVisualNotice}=useAppearance();return <EngineVisualContext.Provider value={states}><div data-orbital-variant={variant} data-orbital-proposal={orbitalProposal?"true":undefined} className={`brand-scene ${small?'small':''}`}><OrbitingCore/><Particles intensity={.15}/>{visualNotice&&<button className="visual-adaptation-notice" onClick={dismissVisualNotice}>{visualNotice==='webgl-unavailable'?text('3D indisponível nesta sessão · apresentação estática.','3D unavailable in this session · static view.'):text('Efeitos reduzidos após instabilidade observada. Personaliza em Configurações / Aparência.','Effects reduced after observed instability. Customise them in Settings / Appearance.')} {text('Dispensar','Dismiss')}</button>}{gpu&&<Suspense fallback={null}><CoreScene animate={animate&&effects.orbits} variant={variant}/></Suspense>}<span className="scene-caption">{orbitalProposal?text("LABORATÓRIO ORBITAL · B APROVADA","ORBITAL LAB · B APPROVED"):text("CYBERSAFE / NÚCLEO VISUAL · ESTADO REPORTADO","CYBERSAFE / VISUAL CORE · REPORTED STATUS")}</span>{orbitalProposal&&gpu&&<div className="orbital-comparison" aria-label={text("Comparação orbital experimental","Experimental orbital comparison")}><button type="button" data-orbital-select="exterior" aria-pressed={variant==='exterior'} onClick={()=>setVariant('exterior')}>{text('A · Exterior','A · Exterior')}</button><button type="button" data-orbital-select="depth" aria-pressed={variant==='depth'} onClick={()=>setVariant('depth')}>{text('B · Profundidade','B · Depth')}</button></div>}</div></EngineVisualContext.Provider>}
export function Particles({intensity=1}:{intensity?:number}){const{effects}=useAppearance();return effects.particles?<ActiveParticles intensity={intensity}/>:null;}
function ActiveParticles({intensity=1}:{intensity?:number}){const ref=useRef<HTMLCanvasElement>(null);const{animate,p,dpr}=useAppearance();useEffect(()=>{const c=ref.current;if(!c)return;const ctx=c.getContext('2d');if(!ctx)return;let frame=0,visible=true,t=0;let w=1,h=1;const count=Math.round(6+intensity*20);const points=Array.from({length:count},(_,i)=>({x:((i*73)%101)/101,y:((i*47)%103)/103,r:1+(i%3)*.5}));const draw=()=>{frame=0;if(document.hidden||!visible)return;ctx.clearRect(0,0,w,h);ctx.fillStyle=palette[p.theme][1];for(const pt of points){const x=(pt.x*w+Math.sin(t+pt.y*6)*12+w)%w;const y=(pt.y*h-t*6+h*100)%h;ctx.globalAlpha=.08+pt.r*.035;if(p.theme==='terminal'){ctx.font='11px Consolas';ctx.fillText((Math.floor(pt.x*10)%2).toString(),x,y)}else{ctx.beginPath();ctx.arc(x,y,pt.r,0,7);ctx.fill()}}if(animate){t+=.016;frame=requestAnimationFrame(draw)}};const wake=()=>{if(!frame)frame=requestAnimationFrame(draw)};const resize=()=>{w=c.clientWidth;h=c.clientHeight;c.width=w*dpr;c.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);wake()};const ro=new ResizeObserver(resize);ro.observe(c);const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)wake()});io.observe(c);document.addEventListener('visibilitychange',wake);resize();return()=>{cancelAnimationFrame(frame);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',wake)}},[animate,p.theme,dpr,intensity]);return <canvas className="particles" ref={ref} aria-hidden="true"/>}
