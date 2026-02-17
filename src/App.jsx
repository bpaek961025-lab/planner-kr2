import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase.js";

// ── Unique planner ID from URL ────────────────────────────────────────────────
function getPlannerID() {
  const params = new URLSearchParams(window.location.search);
  let id = params.get("id");
  if (!id) {
    id = Math.random().toString(36).slice(2,10) + Math.random().toString(36).slice(2,10);
    window.history.replaceState({}, "", `${window.location.pathname}?id=${id}`);
  }
  return id;
}
const PLANNER_ID = getPlannerID();

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORY_COLORS = {
  Work:"#E8754A", Study:"#5B8EE6", Exercise:"#4DBF8F",
  Rest:"#B57BDB", Personal:"#F2C94C", Other:"#7ECEC4",
};
const CATEGORIES = Object.keys(CATEGORY_COLORS);
const HOURS_LIST = Array.from({length:12},(_,i)=>String(i+1));
const MINS_LIST = ["00","15","30","45"];

const STATUS_META = {
  "Not Submitted":{ color:"#666",  bg:"#1a1a2e", icon:"📝" },
  "Submitted":    { color:"#5B8EE6", bg:"#182535", icon:"📤" },
  "Interview":    { color:"#F2C94C", bg:"#231f10", icon:"🎙️" },
  "Rejected":     { color:"#E8754A", bg:"#231510", icon:"❌" },
  "Hired":        { color:"#4DBF8F", bg:"#102018", icon:"🎉" },
};
const STATUSES = Object.keys(STATUS_META);
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_NAMES_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const SCHEDULE_SLOTS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday","Custom 1","Custom 2","Custom 3"];

const DEFAULT_QUESTIONS = [
  {id:"q1",question:"Tell me about yourself.",answer:""},
  {id:"q2",question:"What are your greatest strengths?",answer:""},
  {id:"q3",question:"What is your biggest weakness?",answer:""},
  {id:"q4",question:"Why do you want to work here?",answer:""},
  {id:"q5",question:"Where do you see yourself in 5 years?",answer:""},
  {id:"q6",question:"Describe a challenge you overcame.",answer:""},
];

const DEFAULT_SKILL_TREE = [
  {id:"s1",col:0,row:0,title:"Job Search Begins",desc:"Start your journey",unlocked:true,completed:false,parentId:null},
  {id:"s2",col:1,row:0,title:"Resume & Portfolio",desc:"Polish your CV",unlocked:false,completed:false,parentId:"s1"},
  {id:"s3",col:1,row:1,title:"Network & LinkedIn",desc:"Expand connections",unlocked:false,completed:false,parentId:"s1"},
  {id:"s4",col:2,row:0,title:"Active Applications",desc:"Send out 5+ apps",unlocked:false,completed:false,parentId:"s2"},
  {id:"s5",col:3,row:0,title:"Phone Screening",desc:"Ace the first call",unlocked:false,completed:false,parentId:"s4"},
  {id:"s6",col:3,row:1,title:"Technical Assessment",desc:"Complete test tasks",unlocked:false,completed:false,parentId:"s4"},
  {id:"s7",col:4,row:0,title:"Final Interview",desc:"Full panel interview",unlocked:false,completed:false,parentId:"s5"},
  {id:"s8",col:5,row:0,title:"Offer Received",desc:"You did it!",unlocked:false,completed:false,parentId:"s7"},
];

// ── Time helpers ──────────────────────────────────────────────────────────────
function timeSort24(displayTime) {
  if (!displayTime) return "00:00";
  const [timePart, ampm] = displayTime.split(" ");
  const [hStr, mStr] = timePart.split(":");
  let h = parseInt(hStr, 10);
  if (ampm === "AM") { if (h === 12) h = 0; }
  else { if (h !== 12) h += 12; }
  return String(h).padStart(2,"0") + ":" + mStr;
}

function nextTime(displayTime, hoursAdded) {
  const sort = timeSort24(displayTime);
  const [hStr, mStr] = sort.split(":");
  let totalMins = parseInt(hStr)*60 + parseInt(mStr) + Math.round(hoursAdded*60);
  totalMins = Math.min(totalMins, 24*60 - 1);
  const nh = Math.floor(totalMins/60);
  const nm = totalMins % 60;
  const ampm = nh >= 12 ? "PM" : "AM";
  const h12 = (nh % 12) || 12;
  const mStr2 = nm < 15 ? "00" : nm < 30 ? "15" : nm < 45 ? "30" : "45";
  return { hour: String(h12), min: mStr2, ampm };
}

// ── PieChart ──────────────────────────────────────────────────────────────────
function PieChart({data}) {
  if (!data.length) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"160px",color:"#555",fontSize:"13px",fontStyle:"italic"}}>Add activities to see your day</div>;
  const total = data.reduce((s,d)=>s+d.value,0);
  let cum=0;
  const slices = data.map(d=>{const s=cum/total*360;cum+=d.value;return{...d,start:s,end:cum/total*360};});
  const ptc=(cx,cy,r,deg)=>{const rad=(deg-90)*Math.PI/180;return{x:cx+r*Math.cos(rad),y:cy+r*Math.sin(rad)};};
  const arc=(cx,cy,r,s,e)=>{if(e-s>=360)e=359.999;const a=ptc(cx,cy,r,s),b=ptc(cx,cy,r,e);return`M${cx} ${cy} L${a.x} ${a.y} A${r} ${r} 0 ${e-s>180?1:0} 1 ${b.x} ${b.y}Z`;};
  return (
    <div style={{display:"flex",alignItems:"center",gap:"24px",flexWrap:"wrap"}}>
      <svg width="170" height="170" viewBox="0 0 170 170">
        {slices.map((s,i)=><path key={i} d={arc(85,85,75,s.start,s.end)} fill={s.color} stroke="#0e0e1a" strokeWidth="2"><title>{s.label}: {s.value}h</title></path>)}
        <circle cx="85" cy="85" r="34" fill="#0e0e1a"/>
        <text x="85" y="82" textAnchor="middle" fill="#eee" fontSize="10" fontFamily="DM Sans,sans-serif">Total</text>
        <text x="85" y="97" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700" fontFamily="DM Sans,sans-serif">{total}h</text>
      </svg>
      <div style={{display:"flex",flexDirection:"column",gap:"7px"}}>
        {slices.map((s,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:"8px",fontSize:"13px"}}>
            <div style={{width:"11px",height:"11px",borderRadius:"3px",background:s.color,flexShrink:0}}/>
            <span style={{color:"#ccc"}}>{s.label}</span>
            <span style={{color:"#888",marginLeft:"auto",paddingLeft:"12px"}}>{s.value}h</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── SkillNode ─────────────────────────────────────────────────────────────────
function SkillNode({node,editMode,onToggle,onEdit,onDelete,onAddChild}) {
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState({title:node.title,desc:node.desc});
  const state=!node.unlocked?"locked":node.completed?"completed":"unlocked";
  const save=()=>{onEdit(node.id,draft);setEditing(false);};
  const bc=state==="completed"?"#5B8EE6":state==="unlocked"?"#2a2a50":"#1e1e35";
  const bg=state==="completed"?"#182535":state==="unlocked"?"#1a1a30":"#111120";
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"6px"}}>
      <div onClick={()=>{if(!editMode&&node.unlocked)onToggle(node.id);}}
        style={{width:"148px",borderRadius:"12px",padding:"12px 14px",textAlign:"center",cursor:editMode?"default":(node.unlocked?"pointer":"not-allowed"),border:`2px solid ${bc}`,background:bg,color:state==="locked"?"#444":"#e8e8f0",transition:"all 0.2s",position:"relative",boxShadow:state==="completed"?"0 0 14px #5B8EE625":"none"}}>
        {editMode&&<button onClick={e=>{e.stopPropagation();onDelete(node.id);}} style={{position:"absolute",top:"5px",right:"7px",background:"transparent",border:"none",color:"#E8754A",cursor:"pointer",fontSize:"15px",lineHeight:1}}>×</button>}
        <div style={{fontSize:"18px",marginBottom:"6px"}}>{state==="locked"?"🔒":state==="completed"?"✅":"🔓"}</div>
        {editing?(
          <div onClick={e=>e.stopPropagation()} style={{display:"flex",flexDirection:"column",gap:"5px"}}>
            <input value={draft.title} onChange={e=>setDraft(p=>({...p,title:e.target.value}))} style={{fontSize:"12px",fontWeight:700,textAlign:"center",background:"#0e0e1a",border:"1px solid #2a2a50",borderRadius:"6px",padding:"4px 6px",color:"#fff",width:"100%"}}/>
            <input value={draft.desc} onChange={e=>setDraft(p=>({...p,desc:e.target.value}))} style={{fontSize:"10px",textAlign:"center",background:"#0e0e1a",border:"1px solid #2a2a50",borderRadius:"6px",padding:"3px 6px",color:"#aaa",width:"100%"}}/>
            <button onClick={save} style={{marginTop:"3px",background:"#5B8EE6",color:"#fff",border:"none",borderRadius:"6px",padding:"4px 8px",fontSize:"11px",cursor:"pointer"}}>Save</button>
          </div>
        ):(
          <>
            <div style={{fontWeight:700,fontSize:"12px",marginBottom:"3px",lineHeight:1.3}}>{node.title}</div>
            <div style={{fontSize:"10px",opacity:0.6,lineHeight:1.3}}>{node.desc}</div>
            {editMode&&<button onClick={e=>{e.stopPropagation();setEditing(true);}} style={{marginTop:"7px",background:"#1e1e35",color:"#5B8EE6",border:"1px solid #2a2a50",borderRadius:"6px",padding:"3px 10px",fontSize:"10px",cursor:"pointer"}}>✏️ Edit</button>}
          </>
        )}
      </div>
      {editMode&&<button onClick={()=>onAddChild(node.id)} style={{background:"transparent",border:"1px dashed #2a2a50",color:"#5B8EE6",borderRadius:"8px",padding:"3px 10px",fontSize:"10px",cursor:"pointer"}}>+ branch</button>}
    </div>
  );
}

// ── Job Edit Modal ────────────────────────────────────────────────────────────
function JobEditModal({job,onSave,onClose}) {
  const [draft,setDraft]=useState({...job});
  const inp={background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#e8e8f0",borderRadius:"8px",padding:"9px 12px",fontFamily:"inherit",fontSize:"13px",outline:"none",width:"100%"};
  return (
    <div style={{position:"fixed",inset:0,background:"#000000bb",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:"20px"}}>
      <div style={{background:"#131328",border:"1px solid #2a2a4a",borderRadius:"18px",padding:"28px",width:"100%",maxWidth:"460px",display:"flex",flexDirection:"column",gap:"16px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <span style={{fontSize:"13px",fontWeight:700,color:"#fff",letterSpacing:"1.5px"}}>EDIT APPLICATION</span>
          <button onClick={onClose} style={{background:"transparent",border:"none",color:"#666",fontSize:"20px",cursor:"pointer"}}>×</button>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"4px"}}><span style={{fontSize:"11px",color:"#666",letterSpacing:"1px"}}>COMPANY NAME</span><input value={draft.company} onChange={e=>setDraft(p=>({...p,company:e.target.value}))} style={inp}/></div>
        <div style={{display:"flex",gap:"12px"}}>
          <div style={{display:"flex",flexDirection:"column",gap:"4px",flex:1}}><span style={{fontSize:"11px",color:"#666",letterSpacing:"1px"}}>DEADLINE</span><input type="date" value={draft.deadline} onChange={e=>setDraft(p=>({...p,deadline:e.target.value}))} style={inp}/></div>
          <div style={{display:"flex",flexDirection:"column",gap:"4px",flex:1}}><span style={{fontSize:"11px",color:"#666",letterSpacing:"1px"}}>STATUS</span>
            <select value={draft.status} onChange={e=>setDraft(p=>({...p,status:e.target.value}))} style={{...inp,color:STATUS_META[draft.status]?.color||"#e8e8f0"}}>
              {STATUSES.map(s=><option key={s} value={s}>{STATUS_META[s].icon} {s}</option>)}
            </select>
          </div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"4px"}}><span style={{fontSize:"11px",color:"#666",letterSpacing:"1px"}}>NOTE</span><textarea value={draft.note} onChange={e=>setDraft(p=>({...p,note:e.target.value}))} style={{...inp,resize:"vertical",minHeight:"70px",lineHeight:"1.6"}}/></div>
        <div style={{display:"flex",gap:"10px",justifyContent:"flex-end"}}>
          <button onClick={onClose} style={{background:"#1a1a2e",color:"#888",border:"1px solid #2a2a4a",borderRadius:"8px",padding:"9px 18px",fontSize:"13px",cursor:"pointer"}}>Cancel</button>
          <button onClick={()=>onSave(draft)} style={{background:"#5B8EE6",color:"#fff",border:"none",borderRadius:"8px",padding:"9px 22px",fontSize:"13px",fontWeight:600,cursor:"pointer"}}>Save Changes</button>
        </div>
      </div>
    </div>
  );
}

// ── Calendar Day Modal ────────────────────────────────────────────────────────
function CalendarDayModal({day,month,year,jobs,onClose}) {
  const dateStr=`${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  const dayJobs=jobs.filter(j=>j.deadline===dateStr);
  const weekday=new Date(year,month,day).toLocaleDateString("en-US",{weekday:"long"});
  return (
    <div style={{position:"fixed",inset:0,background:"#000000cc",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:"20px"}} onClick={onClose}>
      <div style={{background:"#131328",border:"1px solid #2a2a4a",borderRadius:"18px",padding:"28px",width:"100%",maxWidth:"400px",display:"flex",flexDirection:"column",gap:"16px"}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between"}}>
          <div>
            <div style={{fontSize:"28px",fontWeight:700,color:"#fff",fontFamily:"'Space Mono',monospace",lineHeight:1}}>{day}</div>
            <div style={{fontSize:"13px",color:"#666",marginTop:"4px"}}>{weekday}, {MONTH_NAMES[month]} {year}</div>
          </div>
          <button onClick={onClose} style={{background:"transparent",border:"none",color:"#555",fontSize:"20px",cursor:"pointer"}}>×</button>
        </div>
        {dayJobs.length===0?(
          <div style={{padding:"24px 0",textAlign:"center",color:"#444",fontSize:"13px",fontStyle:"italic"}}>No applications with this deadline.</div>
        ):(
          <div style={{display:"flex",flexDirection:"column",gap:"10px"}}>
            <div style={{fontSize:"11px",color:"#666",letterSpacing:"1px"}}>{dayJobs.length} APPLICATION{dayJobs.length>1?"S":""} DUE</div>
            {dayJobs.map(job=>{
              const meta=STATUS_META[job.status]||STATUS_META["Not Submitted"];
              const overdue=new Date(dateStr+"T00:00:00")<new Date()&&job.status!=="Hired"&&job.status!=="Rejected";
              return (
                <div key={job.id} style={{padding:"14px 16px",borderRadius:"12px",background:meta.bg,border:`1px solid ${meta.color}44`}}>
                  <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:job.note?"8px":"0"}}>
                    <span style={{fontSize:"18px"}}>{meta.icon}</span>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:700,fontSize:"15px",color:"#e8e8f0"}}>{job.company}</div>
                      <div style={{display:"flex",alignItems:"center",gap:"8px",marginTop:"3px"}}>
                        <span style={{fontSize:"11px",padding:"2px 8px",borderRadius:"20px",background:"#0e0e1a",color:meta.color,border:`1px solid ${meta.color}33`}}>{job.status}</span>
                        {overdue&&<span style={{fontSize:"11px",color:"#E8754A"}}>⚠️ Overdue</span>}
                      </div>
                    </div>
                  </div>
                  {job.note&&<div style={{fontSize:"12px",color:"#777",paddingLeft:"28px",lineHeight:1.5}}>{job.note}</div>}
                </div>
              );
            })}
          </div>
        )}
        <button onClick={onClose} style={{background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#888",borderRadius:"8px",padding:"9px",fontSize:"13px",cursor:"pointer"}}>Close</button>
      </div>
    </div>
  );
}

// ── Job Calendar ──────────────────────────────────────────────────────────────
function JobCalendar({jobs,calYear,calMonth,onPrev,onNext,onDayClick}) {
  const firstDay=new Date(calYear,calMonth,1).getDay();
  const daysInMonth=new Date(calYear,calMonth+1,0).getDate();
  const today=new Date();
  const isToday=d=>today.getFullYear()===calYear&&today.getMonth()===calMonth&&today.getDate()===d;
  const dayJobs={};
  jobs.forEach(j=>{
    if(!j.deadline)return;
    const [y,m,d]=j.deadline.split("-").map(Number);
    if(y===calYear&&m-1===calMonth){if(!dayJobs[d])dayJobs[d]=[];dayJobs[d].push(j);}
  });
  const cells=[];
  for(let i=0;i<firstDay;i++)cells.push(null);
  for(let d=1;d<=daysInMonth;d++)cells.push(d);
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"16px"}}>
        <button onClick={onPrev} style={{background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#888",borderRadius:"8px",padding:"6px 14px",cursor:"pointer",fontSize:"15px"}}>‹</button>
        <span style={{fontWeight:700,fontSize:"15px",color:"#e8e8f0"}}>{MONTH_NAMES[calMonth]} {calYear}</span>
        <button onClick={onNext} style={{background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#888",borderRadius:"8px",padding:"6px 14px",cursor:"pointer",fontSize:"15px"}}>›</button>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:"3px",marginBottom:"4px"}}>
        {DAY_NAMES_SHORT.map(d=><div key={d} style={{textAlign:"center",fontSize:"10px",color:"#444",fontWeight:600,padding:"3px 0",letterSpacing:"1px"}}>{d}</div>)}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:"3px"}}>
        {cells.map((day,i)=>{
          if(!day)return <div key={i}/>;
          const dj=dayJobs[day]||[];
          const tod=isToday(day);
          const clickable=dj.length>0;
          return (
            <div key={i} onClick={()=>clickable&&onDayClick(day)}
              style={{minHeight:"58px",borderRadius:"8px",padding:"5px 6px",background:tod?"#1e1e35":"#0e0e1a",border:`1px solid ${tod?"#5B8EE6":"#1a1a2e"}`,cursor:clickable?"pointer":"default",transition:"all 0.15s"}}
              onMouseEnter={e=>{if(clickable)e.currentTarget.style.border="1px solid #3a3a6a";}}
              onMouseLeave={e=>{e.currentTarget.style.border=`1px solid ${tod?"#5B8EE6":"#1a1a2e"}`;}}
            >
              <div style={{fontSize:"11px",fontWeight:tod?700:400,color:tod?"#5B8EE6":"#666",textAlign:"right",marginBottom:"3px"}}>{day}</div>
              <div style={{display:"flex",flexDirection:"column",gap:"2px"}}>
                {dj.slice(0,2).map(j=>{const meta=STATUS_META[j.status]||STATUS_META["Not Submitted"];return <div key={j.id} title={j.company} style={{fontSize:"9px",background:meta.bg,color:meta.color,borderRadius:"4px",padding:"1px 4px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",lineHeight:"1.6"}}>{meta.icon} {j.company}</div>;})}
                {dj.length>2&&<div style={{fontSize:"9px",color:"#555"}}>+{dj.length-2} more</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{display:"flex",gap:"10px",flexWrap:"wrap",marginTop:"12px",paddingTop:"12px",borderTop:"1px solid #1a1a2e"}}>
        {STATUSES.map(s=>{const m=STATUS_META[s];return <div key={s} style={{display:"flex",alignItems:"center",gap:"5px",fontSize:"11px"}}><div style={{width:"8px",height:"8px",borderRadius:"2px",background:m.bg,border:`1px solid ${m.color}55`}}/><span style={{color:"#555"}}>{m.icon} {s}</span></div>;})}
      </div>
    </div>
  );
}

// ── Q&A Card ──────────────────────────────────────────────────────────────────
function QACard({q,index,onUpdate,onDelete}) {
  const [editingQ,setEditingQ]=useState(false);
  const [editingA,setEditingA]=useState(false);
  const [draftQ,setDraftQ]=useState(q.question);
  const [draftA,setDraftA]=useState(q.answer);
  const words=q.answer.trim()===""?0:q.answer.trim().split(/\s+/).length;
  const chars=q.answer.length;
  const wColor=words>150?"#E8754A":words>=50?"#4DBF8F":"#555";
  const hint=words===0?"":words<50?"Add more detail":words<=150?"✓ Good length":"Consider shortening";
  const hintColor=words<50?"#5B8EE655":words<=150?"#4DBF8F":"#E8754A";
  const saveQ=()=>{onUpdate(q.id,{question:draftQ});setEditingQ(false);};
  const saveA=()=>{onUpdate(q.id,{answer:draftA});setEditingA(false);};
  const cancelQ=()=>{setDraftQ(q.question);setEditingQ(false);};
  const cancelA=()=>{setDraftA(q.answer);setEditingA(false);};
  return (
    <div style={{borderLeft:"3px solid #5B8EE630",paddingLeft:"16px",paddingBottom:"4px"}}>
      <div style={{display:"flex",alignItems:"flex-start",gap:"8px",marginBottom:"8px"}}>
        <span style={{fontFamily:"'Space Mono',monospace",fontSize:"11px",color:"#5B8EE6",marginTop:"3px",flexShrink:0}}>Q{index+1}</span>
        <div style={{flex:1}}>
          {editingQ?(
            <div style={{display:"flex",flexDirection:"column",gap:"6px"}}>
              <input value={draftQ} onChange={e=>setDraftQ(e.target.value)} style={{width:"100%",fontWeight:600,fontSize:"14px",background:"#1a1a2e",border:"1px solid #5B8EE6",borderRadius:"8px",padding:"7px 10px",color:"#e8e8f0",outline:"none",fontFamily:"inherit"}} autoFocus/>
              <div style={{display:"flex",gap:"6px"}}>
                <button onClick={saveQ} style={{background:"#5B8EE6",color:"#fff",border:"none",borderRadius:"7px",padding:"5px 14px",fontSize:"12px",cursor:"pointer",fontWeight:600}}>Save</button>
                <button onClick={cancelQ} style={{background:"#1a1a2e",color:"#888",border:"1px solid #2a2a4a",borderRadius:"7px",padding:"5px 12px",fontSize:"12px",cursor:"pointer"}}>Cancel</button>
              </div>
            </div>
          ):(
            <div style={{display:"flex",alignItems:"center",gap:"8px"}}>
              <span style={{flex:1,fontWeight:600,fontSize:"14px",color:"#e8e8f0",lineHeight:1.4}}>{q.question}</span>
              <button onClick={()=>{setDraftQ(q.question);setEditingQ(true);}} style={{background:"transparent",border:"none",color:"#444",fontSize:"13px",cursor:"pointer",padding:"2px 6px",borderRadius:"5px",flexShrink:0}}>✏️</button>
              <button onClick={()=>onDelete(q.id)} style={{background:"transparent",border:"none",color:"#444",fontSize:"16px",cursor:"pointer",padding:"2px 4px",lineHeight:1,flexShrink:0}}>×</button>
            </div>
          )}
        </div>
      </div>
      {editingA?(
        <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
          <textarea value={draftA} onChange={e=>setDraftA(e.target.value)} style={{width:"100%",background:"#0e0e1a",border:"1px solid #5B8EE6",borderRadius:"10px",color:"#ccc",fontSize:"13px",padding:"12px",minHeight:"100px",resize:"vertical",lineHeight:"1.6",outline:"none",fontFamily:"inherit"}} autoFocus/>
          <div style={{display:"flex",alignItems:"center",gap:"8px",justifyContent:"space-between"}}>
            <div style={{display:"flex",alignItems:"center",gap:"8px"}}>
              <span style={{fontSize:"11px",color:wColor,fontFamily:"'Space Mono',monospace"}}>{draftA.trim()===""?0:draftA.trim().split(/\s+/).length}w</span>
              <span style={{fontSize:"11px",color:"#333"}}>·</span>
              <span style={{fontSize:"11px",color:"#3a3a55"}}>{draftA.length} chars</span>
            </div>
            <div style={{display:"flex",gap:"6px"}}>
              <button onClick={saveA} style={{background:"#5B8EE6",color:"#fff",border:"none",borderRadius:"7px",padding:"6px 16px",fontSize:"12px",cursor:"pointer",fontWeight:600}}>💾 Save Answer</button>
              <button onClick={cancelA} style={{background:"#1a1a2e",color:"#888",border:"1px solid #2a2a4a",borderRadius:"7px",padding:"6px 12px",fontSize:"12px",cursor:"pointer"}}>Cancel</button>
            </div>
          </div>
        </div>
      ):(
        <div>
          {q.answer?(
            <div style={{position:"relative",background:"#0e0e1a",border:"1px solid #1e1e35",borderRadius:"10px",padding:"12px 40px 12px 14px",minHeight:"50px"}}>
              <p style={{fontSize:"13px",color:"#ccc",lineHeight:"1.7",whiteSpace:"pre-wrap",margin:0}}>{q.answer}</p>
              <button onClick={()=>{setDraftA(q.answer);setEditingA(true);}} style={{position:"absolute",top:"10px",right:"10px",background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#555",borderRadius:"6px",padding:"4px 8px",fontSize:"11px",cursor:"pointer"}}>✏️</button>
            </div>
          ):(
            <button onClick={()=>{setDraftA("");setEditingA(true);}} style={{width:"100%",background:"#0e0e1a",border:"1px dashed #2a2a4a",borderRadius:"10px",padding:"16px",color:"#444",fontSize:"13px",cursor:"pointer",textAlign:"center",fontFamily:"inherit"}}>
              + Write your answer
            </button>
          )}
          {q.answer&&(
            <div style={{display:"flex",alignItems:"center",gap:"10px",marginTop:"5px",paddingLeft:"2px"}}>
              <span style={{fontSize:"11px",color:wColor,fontFamily:"'Space Mono',monospace"}}>{words}w</span>
              <span style={{fontSize:"11px",color:"#333"}}>·</span>
              <span style={{fontSize:"11px",color:"#3a3a55"}}>{chars} chars</span>
              {hint&&<span style={{fontSize:"11px",color:hintColor}}>{hint}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [activeTab,setActiveTab]=useState("home");
  const [kstTime,setKstTime]=useState("");
  const [kstDate,setKstDate]=useState("");

  // ── Data state (loaded from Supabase) ────────────────────────────────────
  const [activities,setActivities]=useState([]);
  const [savedSchedules,setSavedSchedules]=useState({});
  const [jobs,setJobs]=useState([]);
  const [questions,setQuestions]=useState(DEFAULT_QUESTIONS);
  const [story,setStory]=useState({background:"",strengths:"",weaknesses:""});
  const [skillTree,setSkillTree]=useState(DEFAULT_SKILL_TREE);
  
  // ── Sync state ────────────────────────────────────────────────────────────
  const [dbLoading,setDbLoading]=useState(true);
  const [syncStatus,setSyncStatus]=useState(""); // "saving"|"saved"|"error"|"copied"
  const saveTimer=useRef(null);
  const loaded=useRef(false);

  // Form state
  const [actHour,setActHour]=useState("9");
  const [actMin,setActMin]=useState("00");
  const [actAmpm,setActAmpm]=useState("AM");
  const [actLabel,setActLabel]=useState("");
  const [actCategory,setActCategory]=useState("Work");
  const [actHours,setActHours]=useState("1");
  const [timeError,setTimeError]=useState("");
  const [saveSlot,setSaveSlot]=useState("Monday");
  const [loadSlot,setLoadSlot]=useState("Monday");
  const [showSavePanel,setShowSavePanel]=useState(false);
  const [jobCompany,setJobCompany]=useState("");
  const [jobDeadline,setJobDeadline]=useState("");
  const [jobNote,setJobNote]=useState("");
  const [jobStatus,setJobStatus]=useState("Not Submitted");
  const [editingJob,setEditingJob]=useState(null);

  const nowKst=new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Seoul"}));
  const [calYear,setCalYear]=useState(nowKst.getFullYear());
  const [calMonth,setCalMonth]=useState(nowKst.getMonth());
  const [calDayModal,setCalDayModal]=useState(null);
  const [skillEditMode,setSkillEditMode]=useState(false);

  // ── Load from Supabase on mount ───────────────────────────────────────────
  useEffect(()=>{
    (async()=>{
      try {
        const {data}=await supabase.from("planner_data").select("data").eq("id",PLANNER_ID).single();
        if(data?.data){
          const d=data.data;
          if(d.activities)setActivities(d.activities);
          if(d.savedSchedules)setSavedSchedules(d.savedSchedules);
          if(d.jobs)setJobs(d.jobs);
          if(d.questions)setQuestions(d.questions);
          if(d.story)setStory(d.story);
          if(d.skillTree)setSkillTree(d.skillTree);
        }
      } catch(e){}
      setDbLoading(false);
      setTimeout(()=>{ loaded.current=true; }, 300);
    })();
  },[]);

  // ── Debounced save to Supabase ────────────────────────────────────────────
  const triggerSave=useCallback((payload)=>{
    if(!loaded.current)return;
    setSyncStatus("saving");
    if(saveTimer.current)clearTimeout(saveTimer.current);
    saveTimer.current=setTimeout(async()=>{
      try {
        await supabase.from("planner_data").upsert({id:PLANNER_ID,data:payload,updated_at:new Date().toISOString()});
        setSyncStatus("saved");
        setTimeout(()=>setSyncStatus(""),2500);
      } catch(e){ setSyncStatus("error"); }
    },1500);
  },[]);

  useEffect(()=>{
    if(loaded.current)
      triggerSave({activities,savedSchedules,jobs,questions,story,skillTree});
  },[activities,savedSchedules,jobs,questions,story,skillTree]);

  // ── KST Clock ────────────────────────────────────────────────────────────
  useEffect(()=>{
    const tick=()=>{
      const kst=new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Seoul"}));
      const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
      const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const h=kst.getHours(),ampm=h>=12?"PM":"AM";
      const h12=String((h%12)||12).padStart(2,"0");
      setKstTime(`${h12}:${String(kst.getMinutes()).padStart(2,"0")}:${String(kst.getSeconds()).padStart(2,"0")} ${ampm}`);
      setKstDate(`${days[kst.getDay()]}, ${months[kst.getMonth()]} ${kst.getDate()}, ${kst.getFullYear()}`);
    };
    tick();const id=setInterval(tick,1000);return()=>clearInterval(id);
  },[]);

  // ── Auto-next time ───────────────────────────────────────────────────────
  useEffect(()=>{
    if(activities.length>0){
      const last=[...activities].sort((a,b)=>b.time.localeCompare(a.time))[0];
      const next=nextTime(last.displayTime,last.hours);
      setActHour(next.hour);setActMin(next.min);setActAmpm(next.ampm);
    }
  },[activities]);

  // ── Copy URL to clipboard ────────────────────────────────────────────────
  function copyURL(){
    navigator.clipboard.writeText(window.location.href).then(()=>{
      setSyncStatus("copied");
      setTimeout(()=>setSyncStatus(""),2000);
    });
  }

  // ── Add Activity ─────────────────────────────────────────────────────────
  function addActivity(){
    if(!actLabel.trim())return;
    const hNum=parseInt(actHour,10);
    let h24=actAmpm==="AM"?(hNum===12?0:hNum):(hNum===12?12:hNum+12);
    const timeSort=String(h24).padStart(2,"0")+":"+actMin;
    const displayTime=`${actHour}:${actMin} ${actAmpm}`;
    const hrs=parseFloat(actHours)||1;
    const currentTotal=activities.reduce((s,a)=>s+a.hours,0);
    if(currentTotal+hrs>24){setTimeError(`Adding ${hrs}h exceeds 24h. ${(24-currentTotal).toFixed(1)}h remaining.`);return;}
    setTimeError("");
    const entry={id:Date.now(),time:timeSort,displayTime,label:actLabel,category:actCategory,hours:hrs};
    setActivities(prev=>[...prev,entry].sort((a,b)=>a.time.localeCompare(b.time)));
    setActLabel("");setActHours("1");
  }

  // ── Save / Load Schedule ─────────────────────────────────────────────────
  function saveSchedule(){if(activities.length===0)return;setSavedSchedules(prev=>({...prev,[saveSlot]:[...activities]}));setShowSavePanel(false);}
  function loadSchedule(){
    const ld=savedSchedules[loadSlot];if(!ld?.length)return;
    const withNewIds=ld.map(a=>({...a,id:Date.now()+Math.random()}));
    const total=activities.reduce((s,a)=>s+a.hours,0)+withNewIds.reduce((s,a)=>s+a.hours,0);
    if(total>24){setTimeError("Loading would exceed 24h. Clear schedule first.");return;}
    setTimeError("");
    setActivities(prev=>[...prev,...withNewIds].sort((a,b)=>a.time.localeCompare(b.time)));
  }
  function overwriteSchedule(){const ld=savedSchedules[loadSlot];if(!ld?.length)return;setActivities(ld.map(a=>({...a,id:Date.now()+Math.random()})).sort((a,b)=>a.time.localeCompare(b.time)));setTimeError("");}

  // ── Jobs ─────────────────────────────────────────────────────────────────
  function addJob(){if(!jobCompany.trim())return;setJobs(prev=>[...prev,{id:Date.now(),company:jobCompany,deadline:jobDeadline,note:jobNote,status:jobStatus}]);setJobCompany("");setJobDeadline("");setJobNote("");setJobStatus("Not Submitted");}
  function saveJobEdit(updated){setJobs(prev=>prev.map(j=>j.id===updated.id?updated:j));setEditingJob(null);}
  function updateQuestion(id,fields){setQuestions(prev=>prev.map(q=>q.id===id?{...q,...fields}:q));}
  function deleteQuestion(id){setQuestions(prev=>prev.filter(q=>q.id!==id));}

  // ── Skill Tree ───────────────────────────────────────────────────────────
  function toggleSkill(id){setSkillTree(prev=>{const node=prev.find(n=>n.id===id);if(!node?.unlocked)return prev;const nowDone=!node.completed;return prev.map(n=>{if(n.id===id)return{...n,completed:nowDone};if(n.parentId===id)return{...n,unlocked:nowDone};return n;});});}
  function editSkill(id,draft){setSkillTree(prev=>prev.map(n=>n.id===id?{...n,...draft}:n));}
  function deleteSkill(id){setSkillTree(prev=>{const gone=new Set([id]);let ch=true;while(ch){ch=false;prev.forEach(n=>{if(n.parentId&&gone.has(n.parentId)&&!gone.has(n.id)){gone.add(n.id);ch=true;}});}return prev.filter(n=>!gone.has(n.id));});}
  function addChildNode(parentId){const parent=skillTree.find(n=>n.id===parentId);if(!parent)return;const sibs=skillTree.filter(n=>n.col===parent.col+1);const row=sibs.length>0?Math.max(...sibs.map(n=>n.row))+1:parent.row;setSkillTree(prev=>[...prev,{id:"s"+Date.now(),col:parent.col+1,row,title:"New Node",desc:"Click edit",unlocked:parent.completed,completed:false,parentId}]);}
  function addNewStage(){const maxCol=Math.max(...skillTree.map(n=>n.col));const lastNodes=skillTree.filter(n=>n.col===maxCol);const parentId=lastNodes.length>0?lastNodes[0].id:null;setSkillTree(prev=>[...prev,{id:"s"+Date.now(),col:maxCol+1,row:0,title:"New Stage",desc:"Click edit",unlocked:parentId?prev.find(n=>n.id===parentId)?.completed||false:false,completed:false,parentId}]);}

  const colMap=skillTree.reduce((acc,n)=>{if(!acc[n.col])acc[n.col]=[];acc[n.col].push(n);return acc;},{});
  const colKeys=Object.keys(colMap).map(Number).sort((a,b)=>a-b);
  const pieData=Object.entries(activities.reduce((acc,a)=>{acc[a.category]=(acc[a.category]||0)+a.hours;return acc;},{})).map(([label,value])=>({label,value,color:CATEGORY_COLORS[label]||"#888"}));
  const totalHours=activities.reduce((s,a)=>s+a.hours,0);
  const sel={background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#e8e8f0",borderRadius:"8px",padding:"8px 10px",fontFamily:"inherit",fontSize:"13px",outline:"none"};
  const tabs=[{id:"home",label:"🏠 Home"},{id:"jobs",label:"💼 Job Tracker"},{id:"story",label:"📖 My Story"},{id:"skills",label:"🌳 Skill Tree"}];
  
  // ── Sync status display ──────────────────────────────────────────────────
  const syncLabel = syncStatus==="saving"?"☁️ Saving...":syncStatus==="saved"?"✓ Saved":syncStatus==="error"?"⚠️ Error":syncStatus==="copied"?"✓ Copied":"";
  const syncColor = syncStatus==="error"?"#E8754A":syncStatus==="saved"||syncStatus==="copied"?"#4DBF8F":"#888";

  // ── Loading screen ────────────────────────────────────────────────────────
  if(dbLoading) return (
    <div style={{minHeight:"100vh",background:"#0e0e1a",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:"16px"}}>
      <div style={{fontFamily:"'Space Mono',monospace",fontSize:"22px",fontWeight:700,color:"#fff"}}>PLANNER<span style={{color:"#E8754A"}}>.</span>KR</div>
      <div style={{fontSize:"13px",color:"#555"}}>Loading your data...</div>
    </div>
  );

  return (
    <div style={{minHeight:"100vh",background:"#0e0e1a",color:"#e8e8f0",fontFamily:"'DM Sans','Segoe UI',sans-serif",paddingBottom:"60px"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;700&family=Space+Mono:wght@400;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:5px;height:5px}
        ::-webkit-scrollbar-track{background:#1a1a2e}
        ::-webkit-scrollbar-thumb{background:#333355;border-radius:3px}
        input,textarea,select{background:#1a1a2e;border:1px solid #2a2a4a;color:#e8e8f0;border-radius:8px;padding:8px 12px;font-family:inherit;font-size:13px;outline:none;transition:border 0.2s}
        input:focus,textarea:focus,select:focus{border-color:#5B8EE6}
        button{cursor:pointer;border:none;font-family:inherit;transition:all 0.15s}
        textarea{resize:vertical;line-height:1.6}
        .tab-btn{padding:10px 20px;border-radius:10px;font-size:13px;font-weight:500;background:transparent;color:#777}
        .tab-btn:hover{background:#1a1a2e;color:#ccc}
        .tab-btn.active{background:#1e1e35;color:#fff;box-shadow:0 0 0 1px #2a2a4a}
        .add-btn{background:#5B8EE6;color:#fff;padding:9px 22px;border-radius:8px;font-size:13px;font-weight:600}
        .add-btn:hover{background:#4a7dd4;transform:translateY(-1px)}
        .card{background:#131328;border:1px solid #1e1e35;border-radius:16px;padding:22px}
        .sec-title{font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#5B8EE6;margin-bottom:16px}
        .lbl{font-size:11px;color:#666;letter-spacing:1px;display:block;margin-bottom:4px}
        .del-btn{background:transparent;color:#444;font-size:17px;padding:2px 6px;border-radius:4px;line-height:1}
        .del-btn:hover{color:#E8754A}
        .icon-btn{background:#1a1a2e;border:1px solid #2a2a4a;color:#888;border-radius:7px;padding:5px 10px;font-size:12px}
        .icon-btn:hover{border-color:#5B8EE6;color:#5B8EE6}
        .slot-chip{padding:5px 12px;border-radius:20px;font-size:12px;cursor:pointer;border:1px solid #2a2a4a;background:#1a1a2e;color:#888;transition:all 0.15s;white-space:nowrap}
        .slot-chip:hover{border-color:#5B8EE6;color:#5B8EE6}
        .slot-chip.has-data{border-color:#5B8EE644;color:#5B8EE6;background:#182535}
        
        /* ===== 반응형: 모바일 최적화 ===== */
        @media(max-width:768px){
          /* 입력 폼 - iOS 줌 방지 */
          input,select,textarea{font-size:16px!important;padding:12px!important}
          /* 버튼 터치 영역 확대 */
          button{min-height:44px;min-width:44px}
          .add-btn{padding:14px 24px!important;font-size:15px!important}
          .del-btn,.icon-btn{min-width:44px;min-height:44px;padding:8px!important}
          /* 카드 패딩 */
          .card{padding:16px!important}
          /* 탭 */
          .tab-btn{padding:12px 18px!important;font-size:14px!important}
          /* 텍스트 세로 방지 */
          *{word-break:break-word;overflow-wrap:break-word}
        }
        
        /* ===== 반응형: 데스크톱 유지 ===== */
        @media(min-width:769px){
          input,select,textarea{font-size:13px}
        }
      `}</style>

      {/* Header - Responsive */}
      <div style={{background:"#0b0b18",borderBottom:"1px solid #1a1a30",padding:"clamp(10px,3vw,18px) clamp(16px,5vw,32px)",position:"sticky",top:0,zIndex:100,display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"clamp(8px,2vw,12px)"}}>
        <div>
          <div style={{fontFamily:"'Space Mono',monospace",fontSize:"clamp(18px,5vw,24px)",fontWeight:700,color:"#fff"}}>PLANNER<span style={{color:"#E8754A"}}>.</span>KR</div>
          <div style={{fontSize:"clamp(9px,2vw,11px)",color:"#555",letterSpacing:"clamp(1px,0.3vw,2px)",marginTop:"2px"}}>DAILY COMMAND CENTER</div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"clamp(8px,2vw,16px)",flexWrap:"wrap"}}>
          {/* Sync status */}
          {syncLabel&&<span style={{fontSize:"clamp(11px,2.5vw,13px)",color:syncColor,fontFamily:"'Space Mono',monospace"}}>{syncLabel}</span>}
          {/* Copy URL */}
          <button onClick={copyURL} style={{background:"#1e1e35",border:"1px solid #2a2a4a",color:"#888",borderRadius:"8px",padding:"clamp(6px,1.5vw,8px) clamp(10px,2vw,14px)",fontSize:"clamp(10px,2vw,12px)",minHeight:"40px"}}>🔗 Copy link</button>
          {/* Clock */}
          <div style={{textAlign:"right"}}>
            <div style={{fontFamily:"'Space Mono',monospace",fontSize:"clamp(16px,4vw,22px)",fontWeight:700,color:"#E8754A",letterSpacing:"clamp(1px,0.3vw,2px)"}}>{kstTime}</div>
            <div style={{fontSize:"clamp(9px,2vw,11px)",color:"#666",marginTop:"2px"}}>🇰🇷 KST · {kstDate}</div>
          </div>
        </div>
      </div>

      {/* Tabs - Responsive */}
      <div style={{display:"flex",gap:"clamp(6px,1.5vw,8px)",padding:"clamp(10px,2vw,14px) clamp(16px,5vw,32px)",overflowX:"auto",WebkitOverflowScrolling:"touch"}}>
        {tabs.map(t=><button key={t.id} className={`tab-btn${activeTab===t.id?" active":""}`} onClick={()=>setActiveTab(t.id)}>{t.label}</button>)}
      </div>

      <div style={{padding:"0 clamp(16px,5vw,32px)",maxWidth:"960px",margin:"0 auto"}}>

        {/* ══ HOME ══ */}
        {activeTab==="home"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"20px"}}>
            <div className="card">
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"16px",flexWrap:"wrap",gap:"10px"}}>
                <div className="sec-title" style={{marginBottom:0}}>Today's Time Distribution</div>
                <div style={{display:"flex",alignItems:"center",gap:"8px"}}>
                  <div style={{width:"110px",height:"5px",background:"#1a1a2e",borderRadius:"3px",overflow:"hidden"}}>
                    <div style={{height:"100%",borderRadius:"3px",background:totalHours>22?"#E8754A":totalHours>18?"#F2C94C":"#4DBF8F",width:`${Math.min(totalHours/24*100,100)}%`,transition:"width 0.4s"}}/>
                  </div>
                  <span style={{fontSize:"11px",color:totalHours>22?"#E8754A":"#777",fontFamily:"'Space Mono',monospace"}}>{totalHours.toFixed(1)}h/24h</span>
                </div>
              </div>
              <PieChart data={pieData}/>
            </div>

            <div className="card">
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"14px"}}>
                <div className="sec-title" style={{marginBottom:0}}>Saved Schedules</div>
                <button onClick={()=>setShowSavePanel(p=>!p)} style={{background:"#1a1a2e",border:"1px solid #2a2a4a",color:"#888",borderRadius:"7px",padding:"5px 12px",fontSize:"12px"}}>{showSavePanel?"▲ Hide":"💾 Save / Load"}</button>
              </div>
              <div style={{display:"flex",gap:"6px",flexWrap:"wrap",marginBottom:"12px"}}>
                {SCHEDULE_SLOTS.map(slot=>(
                  <div key={slot} className={`slot-chip${savedSchedules[slot]?.length?" has-data":""}`}
                    onClick={()=>{setLoadSlot(slot);setSaveSlot(slot);}}
                    style={{borderColor:loadSlot===slot?"#5B8EE6":"",color:loadSlot===slot?"#5B8EE6":"",fontWeight:loadSlot===slot?700:400}}>
                    {slot}{savedSchedules[slot]?.length?` (${savedSchedules[slot].length})`:""}
                  </div>
                ))}
              </div>
              {showSavePanel&&(
                <div style={{background:"#0e0e1a",borderRadius:"12px",padding:"16px",border:"1px solid #1e1e35",display:"flex",flexDirection:"column",gap:"12px"}}>
                  <div style={{fontSize:"12px",color:"#888"}}>Selected: <span style={{color:"#5B8EE6",fontWeight:600}}>{loadSlot}</span>{savedSchedules[loadSlot]?.length?` — ${savedSchedules[loadSlot].length} activities`:""}</div>
                  <div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}>
                    <button onClick={saveSchedule} disabled={activities.length===0} style={{background:activities.length>0?"#5B8EE6":"#1a1a2e",color:activities.length>0?"#fff":"#444",border:"none",borderRadius:"8px",padding:"8px 16px",fontSize:"12px",fontWeight:600,cursor:activities.length>0?"pointer":"default"}}>💾 Save → {saveSlot}</button>
                    {savedSchedules[loadSlot]?.length>0&&<>
                      <button onClick={loadSchedule} style={{background:"#182535",color:"#5B8EE6",border:"1px solid #5B8EE644",borderRadius:"8px",padding:"8px 16px",fontSize:"12px",cursor:"pointer"}}>➕ Merge</button>
                      <button onClick={overwriteSchedule} style={{background:"#231f10",color:"#F2C94C",border:"1px solid #F2C94C44",borderRadius:"8px",padding:"8px 16px",fontSize:"12px",cursor:"pointer"}}>🔄 Replace</button>
                      <button onClick={()=>setSavedSchedules(prev=>{const n={...prev};delete n[loadSlot];return n;})} style={{background:"#231510",color:"#E8754A",border:"1px solid #E8754A44",borderRadius:"8px",padding:"8px 16px",fontSize:"12px",cursor:"pointer"}}>🗑️ Delete</button>
                    </>}
                  </div>
                </div>
              )}
            </div>

            <div className="card">
              <div className="sec-title">Add Activity</div>
              {timeError&&<div style={{background:"#231510",border:"1px solid #E8754A44",borderRadius:"8px",padding:"10px 14px",fontSize:"12px",color:"#E8754A",marginBottom:"14px"}}>⚠️ {timeError}</div>}
              <div style={{display:"flex",gap:"10px",flexWrap:"wrap",alignItems:"flex-end"}}>
                <div style={{display:"flex",flexDirection:"column",gap:"4px"}}>
                  <span className="lbl">TIME</span>
                  <div style={{display:"flex",gap:"4px",alignItems:"center"}}>
                    <select value={actHour} onChange={e=>setActHour(e.target.value)} style={{...sel,width:"60px"}}>{HOURS_LIST.map(h=><option key={h} value={h}>{h}</option>)}</select>
                    <span style={{color:"#555",fontSize:"16px",fontWeight:700}}>:</span>
                    <select value={actMin} onChange={e=>setActMin(e.target.value)} style={{...sel,width:"62px"}}>{MINS_LIST.map(m=><option key={m} value={m}>{m}</option>)}</select>
                    <select value={actAmpm} onChange={e=>setActAmpm(e.target.value)} style={{...sel,width:"65px"}}><option value="AM">AM</option><option value="PM">PM</option></select>
                  </div>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"4px",flex:1,minWidth:"140px"}}>
                  <span className="lbl">ACTIVITY</span>
                  <input placeholder="e.g. Study English" value={actLabel} onChange={e=>{setActLabel(e.target.value);setTimeError("");}} onKeyDown={e=>e.key==="Enter"&&addActivity()}/>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"4px"}}>
                  <span className="lbl">CATEGORY</span>
                  <select value={actCategory} onChange={e=>setActCategory(e.target.value)} style={sel}>{CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"4px"}}>
                  <span className="lbl">HOURS</span>
                  <input type="number" min="0.5" max="24" step="0.5" value={actHours} onChange={e=>{setActHours(e.target.value);setTimeError("");}} style={{width:"70px"}}/>
                </div>
                <button className="add-btn" onClick={addActivity}>+ Add</button>
              </div>
            </div>

            {activities.length>0&&(
              <div className="card">
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"14px"}}>
                  <div className="sec-title" style={{marginBottom:0}}>Schedule</div>
                  <button onClick={()=>setActivities([])} style={{background:"#231510",border:"1px solid #E8754A33",color:"#E8754A",borderRadius:"7px",padding:"5px 12px",fontSize:"11px"}}>Clear All</button>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"7px"}}>
                  {activities.map(a=>(
                    <div key={a.id} style={{display:"flex",alignItems:"center",gap:"12px",padding:"10px 14px",background:"#0e0e1a",borderRadius:"10px",border:"1px solid #1e1e35"}}>
                      <div style={{width:"4px",height:"34px",borderRadius:"2px",background:CATEGORY_COLORS[a.category]||"#888",flexShrink:0}}/>
                      <div style={{fontFamily:"'Space Mono',monospace",fontSize:"12px",color:"#888",width:"82px",flexShrink:0}}>{a.displayTime}</div>
                      <div style={{flex:1,fontSize:"14px"}}>{a.label}</div>
                      <div style={{fontSize:"11px",padding:"2px 9px",borderRadius:"20px",background:"#1a1a2e",color:CATEGORY_COLORS[a.category]||"#888"}}>{a.category}</div>
                      <div style={{fontSize:"12px",color:"#555"}}>{a.hours}h</div>
                      <button className="del-btn" onClick={()=>setActivities(prev=>prev.filter(x=>x.id!==a.id))}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ JOBS ══ */}
        {activeTab==="jobs"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"20px"}}>
            <div className="card">
              <div className="sec-title">Add Application</div>
              <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
                <div style={{display:"flex",gap:"10px",flexWrap:"wrap"}}>
                  <div style={{display:"flex",flexDirection:"column",gap:"4px",flex:1,minWidth:"160px"}}><span className="lbl">COMPANY NAME</span><input placeholder="e.g. Samsung, Kakao, Naver" value={jobCompany} onChange={e=>setJobCompany(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addJob()}/></div>
                  <div style={{display:"flex",flexDirection:"column",gap:"4px"}}><span className="lbl">DEADLINE</span><input type="date" value={jobDeadline} onChange={e=>setJobDeadline(e.target.value)} style={{width:"165px"}}/></div>
                  <div style={{display:"flex",flexDirection:"column",gap:"4px"}}><span className="lbl">STATUS</span><select value={jobStatus} onChange={e=>setJobStatus(e.target.value)} style={{...sel,color:STATUS_META[jobStatus]?.color||"#e8e8f0",width:"160px"}}>{STATUSES.map(s=><option key={s} value={s}>{STATUS_META[s].icon} {s}</option>)}</select></div>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"4px"}}><span className="lbl">NOTE</span><input placeholder="e.g. Requires English cover letter..." value={jobNote} onChange={e=>setJobNote(e.target.value)}/></div>
                <div><button className="add-btn" onClick={addJob}>+ Add Application</button></div>
              </div>
            </div>
            {jobs.length>0?(
              <div className="card">
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"14px",flexWrap:"wrap",gap:"8px"}}>
                  <div className="sec-title" style={{marginBottom:0}}>Applications</div>
                  <div style={{display:"flex",gap:"5px",flexWrap:"wrap"}}>{STATUSES.map(s=>{const count=jobs.filter(j=>j.status===s).length;if(!count)return null;const m=STATUS_META[s];return <span key={s} style={{fontSize:"11px",padding:"2px 8px",borderRadius:"20px",background:m.bg,color:m.color,border:`1px solid ${m.color}33`}}>{m.icon} {count}</span>;})}</div>
                </div>
                <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
                  {jobs.map(job=>{const meta=STATUS_META[job.status]||STATUS_META["Not Submitted"];const overdue=job.deadline&&new Date(job.deadline+"T00:00:00")<new Date()&&job.status!=="Hired"&&job.status!=="Rejected";return(
                    <div key={job.id} style={{padding:"12px 16px",borderRadius:"12px",background:meta.bg,border:`1px solid ${meta.color}33`}}>
                      <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
                        <span style={{fontSize:"16px",flexShrink:0}}>{meta.icon}</span>
                        <span style={{flex:1,fontWeight:600,fontSize:"14px",color:"#e8e8f0"}}>{job.company}</span>
                        {job.deadline&&<span style={{fontSize:"11px",padding:"2px 8px",borderRadius:"20px",background:"#0e0e1a",color:overdue?"#E8754A":"#666",flexShrink:0}}>📅 {job.deadline}{overdue?" ⚠️":""}</span>}
                        <span style={{fontSize:"11px",padding:"2px 8px",borderRadius:"20px",background:"#0e0e1a",color:meta.color,border:`1px solid ${meta.color}33`,flexShrink:0}}>{job.status}</span>
                        <button className="icon-btn" onClick={()=>setEditingJob(job)} style={{flexShrink:0}}>✏️</button>
                        <button className="del-btn" onClick={()=>setJobs(prev=>prev.filter(j=>j.id!==job.id))}>×</button>
                      </div>
                      {job.note&&<div style={{marginTop:"6px",fontSize:"12px",color:"#666",paddingLeft:"26px"}}>{job.note}</div>}
                    </div>
                  );})}
                </div>
              </div>
            ):(
              <div style={{textAlign:"center",padding:"50px 0",color:"#444",fontSize:"14px"}}>No applications yet ↑</div>
            )}
            <div className="card">
              <div className="sec-title">Application Calendar</div>
              <div style={{fontSize:"11px",color:"#444",marginBottom:"14px"}}>Click a date to see application details.</div>
              <JobCalendar jobs={jobs} calYear={calYear} calMonth={calMonth}
                onPrev={()=>{if(calMonth===0){setCalMonth(11);setCalYear(y=>y-1);}else setCalMonth(m=>m-1);}}
                onNext={()=>{if(calMonth===11){setCalMonth(0);setCalYear(y=>y+1);}else setCalMonth(m=>m+1);}}
                onDayClick={day=>setCalDayModal(day)}/>
            </div>
          </div>
        )}

        {/* ══ STORY ══ */}
        {activeTab==="story"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"20px"}}>
            <div className="card">
              <div className="sec-title">My Profile Tree</div>
              <div style={{display:"flex",gap:"14px",flexWrap:"wrap"}}>
                {[{key:"background",icon:"🌱",label:"Background",color:"#4DBF8F",placeholder:"Your education, experience, origin story..."},{key:"strengths",icon:"⚡",label:"Strengths",color:"#F2C94C",placeholder:"What you excel at..."},{key:"weaknesses",icon:"🔧",label:"Weaknesses",color:"#E8754A",placeholder:"Areas for growth..."}].map(({key,icon,label,color,placeholder})=>(
                  <div key={key} style={{flex:1,minWidth:"200px",background:"#0e0e1a",borderRadius:"14px",padding:"16px",border:`1px solid ${color}33`,position:"relative",overflow:"hidden"}}>
                    <div style={{position:"absolute",top:0,left:0,right:0,height:"3px",background:color}}/>
                    <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"10px"}}><span style={{fontSize:"18px"}}>{icon}</span><span style={{fontSize:"12px",fontWeight:700,color,letterSpacing:"1px",textTransform:"uppercase"}}>{label}</span></div>
                    <textarea value={story[key]} placeholder={placeholder} onChange={e=>setStory(p=>({...p,[key]:e.target.value}))} style={{width:"100%",background:"transparent",border:"none",color:"#ccc",fontSize:"13px",padding:0,minHeight:"100px"}}/>
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <div className="sec-title">Interview Q&A</div>
              <div style={{display:"flex",flexDirection:"column",gap:"24px"}}>
                {questions.map((q,i)=><QACard key={q.id} q={q} index={i} onUpdate={updateQuestion} onDelete={deleteQuestion}/>)}
                <button onClick={()=>setQuestions(prev=>[...prev,{id:`q${Date.now()}`,question:"New question...",answer:""}])} style={{alignSelf:"flex-start",background:"#1a1a2e",color:"#5B8EE6",padding:"8px 16px",borderRadius:"8px",fontSize:"13px",border:"1px solid #2a2a4a"}}>+ Add Question</button>
              </div>
            </div>
          </div>
        )}

        {/* ══ SKILLS ══ */}
        {activeTab==="skills"&&(
          <div style={{display:"flex",flexDirection:"column",gap:"20px"}}>
            <div className="card">
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"14px"}}>
                <div className="sec-title" style={{marginBottom:0}}>Job Hunting Skill Tree</div>
                <button onClick={()=>setSkillEditMode(p=>!p)} style={{background:skillEditMode?"#E8754A18":"#1e1e35",color:skillEditMode?"#E8754A":"#888",border:`1px solid ${skillEditMode?"#E8754A44":"#2a2a4a"}`,borderRadius:"8px",padding:"7px 14px",fontSize:"12px"}}>{skillEditMode?"✓ Done Editing":"✏️ Edit Tree"}</button>
              </div>
              <div style={{fontSize:"11px",color:skillEditMode?"#E8754A77":"#444",marginBottom:"16px"}}>{skillEditMode?"Edit mode: rename/delete nodes, add branches.":"Click an unlocked node to complete it."}</div>
              <div style={{overflowX:"auto",paddingBottom:"12px"}}>
                <div style={{display:"flex",alignItems:"flex-start",minWidth:"fit-content"}}>
                  {colKeys.map((col,ci)=>(
                    <div key={col} style={{display:"flex",alignItems:"center"}}>
                      <div style={{display:"flex",flexDirection:"column",gap:"14px",alignItems:"center"}}>
                        {(colMap[col]||[]).sort((a,b)=>a.row-b.row).map(node=><SkillNode key={node.id} node={node} editMode={skillEditMode} onToggle={toggleSkill} onEdit={editSkill} onDelete={deleteSkill} onAddChild={addChildNode}/>)}
                      </div>
                      {ci<colKeys.length-1&&<div style={{display:"flex",alignItems:"center",padding:"0 8px",minHeight:"60px"}}><div style={{position:"relative",display:"flex",alignItems:"center"}}><div style={{width:"28px",height:"2px",background:"#2a2a4a"}}/><div style={{borderLeft:"7px solid #2a2a4a",borderTop:"5px solid transparent",borderBottom:"5px solid transparent"}}/></div></div>}
                    </div>
                  ))}
                  {skillEditMode&&<div style={{display:"flex",alignItems:"center",paddingLeft:"14px"}}><button onClick={addNewStage} style={{background:"#1a1a2e",border:"1px dashed #2a2a50",color:"#5B8EE6",borderRadius:"10px",padding:"14px 16px",fontSize:"12px",whiteSpace:"nowrap"}}>+ New Stage</button></div>}
                </div>
              </div>
            </div>
            <div className="card">
              <div className="sec-title">Progress</div>
              <div style={{display:"flex",flexDirection:"column",gap:"7px",marginBottom:"14px"}}>
                {skillTree.map(node=>{const state=!node.unlocked?"locked":node.completed?"completed":"unlocked";return(
                  <div key={node.id} style={{display:"flex",alignItems:"center",gap:"12px",padding:"7px 12px",borderRadius:"8px",background:"#0e0e1a",opacity:state==="locked"?0.4:1}}>
                    <span style={{fontSize:"13px"}}>{state==="completed"?"✅":state==="unlocked"?"🔓":"🔒"}</span>
                    <span style={{flex:1,fontSize:"13px"}}>{node.title}</span>
                    <span style={{fontSize:"11px",padding:"2px 8px",borderRadius:"20px",background:state==="completed"?"#182535":state==="unlocked"?"#1a1a30":"#111120",color:state==="completed"?"#5B8EE6":state==="unlocked"?"#888":"#333"}}>{state}</span>
                  </div>
                );})}
              </div>
              <div style={{background:"#0e0e1a",borderRadius:"8px",height:"8px",overflow:"hidden"}}><div style={{height:"100%",borderRadius:"8px",background:"linear-gradient(90deg,#5B8EE6,#4DBF8F)",width:`${skillTree.length?(skillTree.filter(n=>n.completed).length/skillTree.length*100).toFixed(0):0}%`,transition:"width 0.5s"}}/></div>
              <div style={{fontSize:"12px",color:"#666",marginTop:"8px",textAlign:"right"}}>{skillTree.filter(n=>n.completed).length} / {skillTree.length} completed</div>
            </div>
          </div>
        )}
      </div>

      {editingJob&&<JobEditModal job={editingJob} onSave={saveJobEdit} onClose={()=>setEditingJob(null)}/>}
      {calDayModal&&<CalendarDayModal day={calDayModal} month={calMonth} year={calYear} jobs={jobs} onClose={()=>setCalDayModal(null)}/>}
    </div>
  );
}
