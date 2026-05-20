import { useState, useEffect, useRef, useCallback } from "react";
import { ref, onValue, set, push, remove, update } from "firebase/database";
import { db } from "./firebase.js";

// ══════════════════════════════════════════════
// CONFIG
// ══════════════════════════════════════════════
const TEACHER_PIN    = "1234";
const TOTAL_SESSIONS = 6;
const CODE_DURATION  = 60;
const SESSION_LABELS = Array.from({ length: TOTAL_SESSIONS }, (_, i) => `第${i + 1}回`);

function genCode() { return Math.floor(1000 + Math.random() * 9000).toString(); }

// ══════════════════════════════════════════════
// CERTIFICATE PRINT
// ══════════════════════════════════════════════
function printCertificate(name, studentNo, count) {
  const isKaiken = count === TOTAL_SESSIONS;
  const today = new Date().toLocaleDateString("ja-JP", { year:"numeric", month:"long", day:"numeric" });
  const stars = Array.from({ length: TOTAL_SESSIONS }, (_, i) =>
    `<span style="color:${i < count ? "#D97706" : "#E7E5E4"};font-size:28px">${i < count ? "★" : "☆"}</span>`
  ).join("");

  const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8">
<title>参加証明書 - ${name}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;700;900&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Noto Serif JP','Hiragino Mincho Pro',serif;background:#fff}
  @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.no-print{display:none}}
  .cert{width:190mm;min-height:260mm;margin:10mm auto;border:4px solid ${isKaiken?"#D97706":"#1C1917"};display:flex;flex-direction:column;box-shadow:0 4px 24px rgba(0,0,0,.12)}
  .top-bar{background:#1C1917;height:12px}
  .body{flex:1;padding:40px 48px;display:flex;flex-direction:column;align-items:center}
  .title{font-size:36px;font-weight:900;color:#1C1917;letter-spacing:.15em;margin-bottom:12px}
  .gold-rule{width:160px;height:3px;background:#D97706;margin:0 auto 32px}
  .name{font-size:32px;font-weight:900;color:#1C1917;margin-bottom:6px}
  .no{font-size:14px;color:#78716C;margin-bottom:28px}
  .body-text{font-size:15px;color:#1C1917;line-height:2;text-align:center;margin-bottom:24px}
  .stars{margin-bottom:8px}
  .count-text{font-size:13px;color:#78716C;margin-bottom:32px}
  .divider{width:120px;height:1px;background:#E7E5E4;margin:0 auto 28px}
  .date-issuer{font-size:13px;color:#78716C;text-align:center;line-height:2;margin-bottom:20px}
  .stamp{width:64px;height:64px;border:2px solid #E7E5E4;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;color:#D6D3D1;margin:0 auto}
  .bottom-bar{height:12px;background:${isKaiken?"#D97706":"#1C1917"}}
  .print-btn{display:block;margin:16px auto;padding:10px 28px;background:#1C1917;color:#fff;border:none;border-radius:8px;font-size:14px;cursor:pointer;font-family:sans-serif}
</style></head><body>
<button class="no-print print-btn" onclick="window.print()">🖨 印刷する</button>
<div class="cert">
  <div class="top-bar"></div>
  <div class="body">
    <div class="title">${isKaiken ? "皆　勤　賞" : "参 加 証 明 書"}</div>
    <div class="gold-rule"></div>
    <div class="name">${name}　殿</div>
    <div class="no">学籍番号　${studentNo}</div>
    <div class="body-text">${isKaiken
      ? `あなたは国家試験対策講座（全${TOTAL_SESSIONS}回）に<br>全回参加されました。<br>その熱意と努力を称え、ここに皆勤賞を授与します。`
      : `あなたは国家試験対策講座（全${TOTAL_SESSIONS}回）に<br>計 <strong>${count}</strong> 回 参加されたことを証明します。`
    }</div>
    <div class="stars">${stars}</div>
    <div class="count-text">${count} / ${TOTAL_SESSIONS} 回参加</div>
    <div class="divider"></div>
    <div class="date-issuer">${today}<br>日本文理大学　国家試験対策講座　担当教員</div>
    <div class="stamp">印</div>
  </div>
  <div class="bottom-bar"></div>
</div></body></html>`;

  const win = window.open("", "_blank");
  win.document.write(html);
  win.document.close();
}

// ══════════════════════════════════════════════
// ATOMS
// ══════════════════════════════════════════════
function Badge({ count }) {
  const c  = count === TOTAL_SESSIONS ? "#D97706" : count >= 4 ? "#10b981" : "#64748b";
  const bg = count === TOTAL_SESSIONS ? "#fffbeb" : count >= 4 ? "#ecfdf5" : "#f1f5f9";
  return (
    <span style={{ padding:"2px 10px", borderRadius:99, fontSize:11, fontWeight:800, background:bg, color:c }}>
      {count}/{TOTAL_SESSIONS}回 {count === TOTAL_SESSIONS && "🏆"}
    </span>
  );
}

function Toast({ msg, type, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 2800); return () => clearTimeout(t); }, []);
  const cfg = { success:["#ecfdf5","#065f46"], error:["#fef2f2","#991b1b"], warn:["#fffbeb","#78350f"] }[type] || ["#ecfdf5","#065f46"];
  return (
    <div style={{ position:"fixed", top:20, right:20, zIndex:9999, padding:"11px 18px",
      borderRadius:12, fontSize:13, fontWeight:700, background:cfg[0], color:cfg[1],
      boxShadow:"0 8px 28px rgba(0,0,0,.1)", animation:"sin .2s ease" }}>
      {msg}
      <style>{`@keyframes sin{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:translateX(0)}}`}</style>
    </div>
  );
}

function Spinner() {
  return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center",
      background:"#fafaf8", fontFamily:"'Noto Sans JP',sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ width:40, height:40, border:"3px solid #e7e5e4", borderTopColor:"#D97706",
          borderRadius:"50%", animation:"spin .8s linear infinite", margin:"0 auto 16px" }} />
        <div style={{ fontSize:13, color:"#a8a29e" }}>接続中...</div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

// ══════════════════════════════════════════════
// MODE SELECT
// ══════════════════════════════════════════════
function ModeSelect({ onSelect }) {
  return (
    <div style={{ minHeight:"100vh", background:"#fafaf8",
      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
      padding:32, fontFamily:"'Noto Sans JP','Hiragino Kaku Gothic Pro',sans-serif",
      position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", inset:0, pointerEvents:"none", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:-80, left:-80, width:300, height:300, borderRadius:"50%",
          background:"radial-gradient(circle,rgba(251,191,36,.1) 0%,transparent 70%)" }} />
        <div style={{ position:"absolute", bottom:-60, right:-60, width:240, height:240, borderRadius:"50%",
          background:"radial-gradient(circle,rgba(16,185,129,.07) 0%,transparent 70%)" }} />
      </div>
      <div style={{ position:"relative", textAlign:"center", marginBottom:48 }}>
        <div style={{ display:"inline-block", padding:"4px 16px", borderRadius:99,
          background:"#fef3c7", border:"1px solid #fde68a",
          fontSize:11, fontWeight:800, color:"#92400e", marginBottom:14 }}>
          国家試験対策講座
        </div>
        <div style={{ fontSize:32, fontWeight:900, color:"#1c1917", marginBottom:6 }}>出席管理システム</div>
        <div style={{ fontSize:13, color:"#a8a29e" }}>全{TOTAL_SESSIONS}回 · 自由参加 · 参加証明書発行</div>
      </div>
      <div style={{ display:"flex", gap:16, flexWrap:"wrap", justifyContent:"center", position:"relative" }}>
        {[
          { key:"student", icon:"✏️", label:"参加登録", sub:"学籍番号・名前・コードを入力", hoverC:"#fbbf24" },
          { key:"teacher-login", icon:"🔑", label:"教員管理", sub:"出席管理・証明書発行・CSV出力", dark:true },
        ].map(btn => (
          <button key={btn.key} onClick={() => onSelect(btn.key)} style={{
            all:"unset", cursor:"pointer", width:220, padding:"28px 20px", borderRadius:20,
            background: btn.dark ? "#1c1917" : "#fff",
            border: `2px solid ${btn.dark ? "#1c1917" : "#e7e5e4"}`,
            textAlign:"center", transition:"all .2s",
            boxShadow: btn.dark ? "0 2px 8px rgba(0,0,0,.12)" : "0 2px 8px rgba(0,0,0,.04)",
          }}
            onMouseOver={e => { e.currentTarget.style.transform="translateY(-4px)"; e.currentTarget.style.boxShadow=`0 12px 32px rgba(0,0,0,.15)`; if(btn.hoverC) e.currentTarget.style.borderColor=btn.hoverC; }}
            onMouseOut={e => { e.currentTarget.style.transform=""; e.currentTarget.style.boxShadow=btn.dark?"0 2px 8px rgba(0,0,0,.12)":"0 2px 8px rgba(0,0,0,.04)"; e.currentTarget.style.borderColor=btn.dark?"#1c1917":"#e7e5e4"; }}
          >
            <div style={{ fontSize:44, marginBottom:12 }}>{btn.icon}</div>
            <div style={{ fontSize:18, fontWeight:900, color:btn.dark?"#fafaf8":"#1c1917", marginBottom:6 }}>{btn.label}</div>
            <div style={{ fontSize:12, color:btn.dark?"#78716c":"#a8a29e", lineHeight:1.7 }}>{btn.sub}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════
// PIN LOGIN
// ══════════════════════════════════════════════
function PinLogin({ onSuccess, onBack }) {
  const [pin, setPin] = useState(["","","",""]);
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);
  const refs = [useRef(),useRef(),useRef(),useRef()];
  useEffect(() => refs[0].current?.focus(), []);

  function input(i, val) {
    if (!/^\d?$/.test(val)) return;
    const n=[...pin]; n[i]=val; setPin(n); setError(false);
    if (val && i<3) refs[i+1].current?.focus();
    if (i===3 && val) {
      const full=[...n.slice(0,3),val].join("");
      setTimeout(() => {
        if (full===TEACHER_PIN) { onSuccess(); }
        else { setShake(true); setError(true); setPin(["","","",""]); setTimeout(()=>{setShake(false);refs[0].current?.focus();},500); }
      }, 80);
    }
  }
  function bksp(i,e) { if(e.key==="Backspace"&&!pin[i]&&i>0) refs[i-1].current?.focus(); }

  return (
    <div style={{ minHeight:"100vh", background:"#fafaf8", display:"flex", flexDirection:"column",
      alignItems:"center", justifyContent:"center", padding:24,
      fontFamily:"'Noto Sans JP','Hiragino Kaku Gothic Pro',sans-serif" }}>
      <button onClick={onBack} style={{ all:"unset",cursor:"pointer",fontSize:13,color:"#a8a29e",position:"absolute",top:24,left:24 }}>← 戻る</button>
      <div style={{ textAlign:"center", marginBottom:32 }}>
        <div style={{ fontSize:44, marginBottom:12 }}>🔑</div>
        <div style={{ fontSize:22, fontWeight:900, color:"#1c1917", marginBottom:4 }}>教員ログイン</div>
        <div style={{ fontSize:13, color:"#a8a29e" }}>PINを入力してください</div>
      </div>
      <div style={{ display:"flex", gap:10, justifyContent:"center", marginBottom:20, animation:shake?"shake .4s ease":"none" }}>
        {pin.map((v,i) => (
          <input key={i} ref={refs[i]} value={v} onChange={e=>input(i,e.target.value)} onKeyDown={e=>bksp(i,e)}
            maxLength={1} type="password" inputMode="numeric"
            style={{ width:58,height:58,borderRadius:12,textAlign:"center",fontSize:24,fontWeight:900,
              outline:"none", border:`2px solid ${error?"#fca5a5":v?"#fbbf24":"#e7e5e4"}`,
              background:v?"#fffbeb":"#fff", color:"#1c1917", transition:"border-color .15s" }} />
        ))}
      </div>
      {error && <div style={{ fontSize:13,color:"#dc2626",fontWeight:600 }}>PINが正しくありません</div>}
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}25%,75%{transform:translateX(-8px)}50%{transform:translateX(8px)}}`}</style>
    </div>
  );
}

// ══════════════════════════════════════════════
// STUDENT CHECK-IN  (Firebase書き込み)
// ══════════════════════════════════════════════
function StudentCheckin({ onBack }) {
  const [sessionData, setSessionData] = useState(null); // { index, code, startedAt }
  const [attendance,  setAttendance]  = useState({});
  const [loading,     setLoading]     = useState(true);
  const [studentNo,   setStudentNo]   = useState("");
  const [name,        setName]        = useState("");
  const [code,        setCode]        = useState("");
  const [phase,       setPhase]       = useState("form");
  const [errMsg,      setErrMsg]      = useState("");
  const noRef = useRef();

  // Firebase購読
  useEffect(() => {
    const unsubSession = onValue(ref(db, "activeSession"), snap => {
      setSessionData(snap.exists() ? snap.val() : null);
      setLoading(false);
    });
    const unsubAtt = onValue(ref(db, "attendance"), snap => {
      setAttendance(snap.exists() ? snap.val() : {});
    });
    return () => { unsubSession(); unsubAtt(); };
  }, []);

  useEffect(() => { if (!loading) noRef.current?.focus(); }, [loading]);

  const isOpen = !!sessionData?.code;
  const sessionIndex = sessionData?.index;

  async function submit() {
    if (!isOpen)          { setErrMsg("現在受付中の回がありません"); setPhase("error"); return; }
    if (!studentNo.trim()){ setErrMsg("学籍番号を入力してください"); setPhase("error"); return; }
    if (!name.trim())     { setErrMsg("名前を入力してください");     setPhase("error"); return; }
    if (code.trim() !== sessionData.code) { setErrMsg("コードが正しくありません"); setPhase("error"); return; }

    // 二重登録チェック
    const existing = attendance[sessionIndex] || {};
    const dup = Object.values(existing).find(r => r.studentNo === studentNo.trim());
    if (dup) { setPhase("already"); return; }

    // Firebase書き込み
    const time = new Date().toLocaleTimeString("ja-JP", { hour:"2-digit", minute:"2-digit" });
    await push(ref(db, `attendance/${sessionIndex}`), {
      studentNo: studentNo.trim(),
      name: name.trim(),
      time,
    });
    setPhase("success");
  }

  function reset() { setPhase("form"); setStudentNo(""); setName(""); setCode(""); setErrMsg(""); }

  if (loading) return <Spinner />;

  if (phase==="success") return (
    <div style={{ minHeight:"100vh", background:"#ecfdf5", display:"flex", alignItems:"center",
      justifyContent:"center", fontFamily:"'Noto Sans JP',sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ fontSize:80, marginBottom:16 }}>✅</div>
        <div style={{ fontSize:24, fontWeight:900, color:"#065f46", marginBottom:6 }}>参加を記録しました</div>
        <div style={{ fontSize:14, color:"#6ee7b7", marginBottom:32 }}>{name}　{SESSION_LABELS[sessionIndex]}</div>
        <button onClick={reset} style={{ all:"unset",cursor:"pointer",padding:"12px 36px",
          borderRadius:12,background:"#10b981",color:"#fff",fontSize:15,fontWeight:800 }}>戻る</button>
      </div>
    </div>
  );

  if (phase==="already") return (
    <div style={{ minHeight:"100vh", background:"#fffbeb", display:"flex", alignItems:"center",
      justifyContent:"center", fontFamily:"'Noto Sans JP',sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ fontSize:80, marginBottom:16 }}>⚠️</div>
        <div style={{ fontSize:22, fontWeight:900, color:"#78350f", marginBottom:6 }}>すでに登録済みです</div>
        <div style={{ fontSize:14, color:"#92400e", marginBottom:32 }}>{SESSION_LABELS[sessionIndex]}</div>
        <button onClick={reset} style={{ all:"unset",cursor:"pointer",padding:"12px 36px",
          borderRadius:12,background:"#f59e0b",color:"#fff",fontSize:15,fontWeight:800 }}>戻る</button>
      </div>
    </div>
  );

  if (phase==="error") return (
    <div style={{ minHeight:"100vh", background:"#fef2f2", display:"flex", alignItems:"center",
      justifyContent:"center", fontFamily:"'Noto Sans JP',sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ fontSize:80, marginBottom:16 }}>❌</div>
        <div style={{ fontSize:22, fontWeight:900, color:"#991b1b", marginBottom:6 }}>{errMsg}</div>
        <button onClick={reset} style={{ all:"unset",cursor:"pointer",padding:"12px 36px",
          borderRadius:12,background:"#ef4444",color:"#fff",fontSize:15,fontWeight:800 }}>やり直す</button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:"#fafaf8", display:"flex", flexDirection:"column",
      alignItems:"center", justifyContent:"center", padding:24,
      fontFamily:"'Noto Sans JP','Hiragino Kaku Gothic Pro',sans-serif" }}>
      <button onClick={onBack} style={{ all:"unset",cursor:"pointer",fontSize:13,color:"#a8a29e",position:"absolute",top:24,left:24 }}>← 戻る</button>
      <div style={{ width:"100%", maxWidth:400 }}>
        <div style={{ textAlign:"center", marginBottom:24 }}>
          <div style={{ display:"inline-block",padding:"3px 14px",borderRadius:99,background:"#fef3c7",
            border:"1px solid #fde68a",fontSize:11,fontWeight:800,color:"#92400e",marginBottom:10 }}>
            国家試験対策講座
          </div>
          <div style={{ fontSize:22,fontWeight:900,color:"#1c1917",marginBottom:4 }}>参加登録</div>
        </div>

        {/* 受付状況 */}
        <div style={{ marginBottom:16,padding:"9px 14px",borderRadius:10,display:"flex",alignItems:"center",gap:8,
          background:isOpen?"#ecfdf5":"#f5f5f4",border:`1px solid ${isOpen?"#6ee7b7":"#e7e5e4"}` }}>
          <span style={{ width:8,height:8,borderRadius:"50%",flexShrink:0,
            background:isOpen?"#10b981":"#d6d3d1",
            boxShadow:isOpen?"0 0 8px rgba(16,185,129,.5)":"none" }} />
          <span style={{ fontSize:12,fontWeight:600,color:isOpen?"#065f46":"#a8a29e" }}>
            {isOpen ? `${SESSION_LABELS[sessionIndex]} 受付中` : "現在受付中の回はありません"}
          </span>
        </div>

        <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:20,padding:24 }}>
          {[
            {label:"学籍番号",id:"noIn",ref:noRef,val:studentNo,set:setStudentNo,ph:"例：202733000",next:"nameIn",size:18},
            {label:"名前",id:"nameIn",val:name,set:setName,ph:"例：田中　蓮",next:"codeIn",size:18},
          ].map(f => (
            <div key={f.label} style={{ marginBottom:16 }}>
              <label style={{ fontSize:11,fontWeight:700,color:"#a8a29e",letterSpacing:1,display:"block",marginBottom:7 }}>{f.label}</label>
              <input id={f.id} ref={f.ref||undefined} value={f.val}
                onChange={e=>f.set(e.target.value)}
                onKeyDown={e=>e.key==="Enter"&&document.getElementById(f.next)?.focus()}
                placeholder={f.ph}
                style={{ width:"100%",boxSizing:"border-box",border:"2px solid #e7e5e4",borderRadius:10,
                  background:"#fafaf8",color:"#1c1917",padding:"11px 14px",fontSize:f.size,
                  fontWeight:600,outline:"none",transition:"border-color .15s" }}
                onFocus={e=>e.target.style.borderColor="#fbbf24"}
                onBlur={e=>e.target.style.borderColor="#e7e5e4"} />
            </div>
          ))}
          <div style={{ marginBottom:22 }}>
            <label style={{ fontSize:11,fontWeight:700,color:"#a8a29e",letterSpacing:1,display:"block",marginBottom:7 }}>
              出席コード <span style={{ fontWeight:400 }}>（スクリーンに表示中）</span>
            </label>
            <input id="codeIn" value={code} onChange={e=>setCode(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&submit()} placeholder="4桁" maxLength={4} inputMode="numeric"
              style={{ width:"100%",boxSizing:"border-box",border:"2px solid #e7e5e4",borderRadius:10,
                background:"#fafaf8",color:"#f59e0b",padding:"11px 14px",fontSize:38,fontWeight:900,
                outline:"none",letterSpacing:14,textAlign:"center",transition:"border-color .15s" }}
              onFocus={e=>e.target.style.borderColor="#fbbf24"}
              onBlur={e=>e.target.style.borderColor="#e7e5e4"} />
          </div>
          <button onClick={submit} style={{ all:"unset",cursor:isOpen?"pointer":"not-allowed",
            width:"100%",boxSizing:"border-box",padding:"14px",borderRadius:12,textAlign:"center",
            background:isOpen?"#1c1917":"#e7e5e4",color:isOpen?"#fafaf8":"#a8a29e",
            fontSize:15,fontWeight:800,transition:"all .15s" }}>
            参加を登録する
          </button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════
// TEACHER PANEL  (Firebase読み書き)
// ══════════════════════════════════════════════
function TeacherPanel({ onLogout }) {
  const [attendance,   setAttendance]   = useState({});
  const [sessionData,  setSessionData]  = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [view,         setView]         = useState("dashboard");
  const [viewSession,  setViewSession]  = useState(0);
  const [timer,        setTimer]        = useState(0);
  const [toast,        setToast]        = useState(null);
  const [certModal,    setCertModal]    = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((msg, type="success") => setToast({msg,type}), []);

  // Firebase購読
  useEffect(() => {
    const unsubAtt = onValue(ref(db,"attendance"), snap => {
      setAttendance(snap.exists() ? snap.val() : {});
      setLoading(false);
    });
    const unsubSess = onValue(ref(db,"activeSession"), snap => {
      setSessionData(snap.exists() ? snap.val() : null);
    });
    return () => { unsubAtt(); unsubSess(); };
  }, []);

  // コードタイマー
  useEffect(() => {
    if (!sessionData?.code) { setTimer(0); return; }
    const elapsed = Math.floor((Date.now() - (sessionData.codeIssuedAt||Date.now())) / 1000);
    const remaining = Math.max(0, CODE_DURATION - elapsed);
    setTimer(remaining);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(async () => {
      setTimer(t => {
        if (t <= 1) {
          const newCode = genCode();
          update(ref(db,"activeSession"), { code: newCode, codeIssuedAt: Date.now() });
          return CODE_DURATION;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [sessionData?.code]);

  async function startSession(idx) {
    const code = genCode();
    await set(ref(db,"activeSession"), {
      index: idx,
      code,
      codeIssuedAt: Date.now(),
    });
    showToast(`${SESSION_LABELS[idx]} の受付を開始しました`);
    setView("checkin");
  }

  async function stopSession() {
    await set(ref(db,"activeSession"), null);
    showToast("受付を終了しました", "warn");
  }

  async function removeRecord(sessionIdx, key) {
    await remove(ref(db, `attendance/${sessionIdx}/${key}`));
    showToast("削除しました", "warn");
  }

  function doCSV() {
    // 全参加者を集める
    const allNos = new Set();
    const nameMap = {};
    Object.values(attendance).forEach(recs => {
      Object.values(recs).forEach(r => { allNos.add(r.studentNo); nameMap[r.studentNo] = r.name; });
    });
    if (!allNos.size) { showToast("データがありません","error"); return; }

    const header = ["学籍番号","氏名",...SESSION_LABELS,"参加回数"];
    const rows = [...allNos].map(no => {
      const cols = SESSION_LABELS.map((_,i) =>
        Object.values(attendance[i]||{}).find(r=>r.studentNo===no) ? "○" : ""
      );
      return [no, nameMap[no], ...cols, cols.filter(c=>c==="○").length];
    }).sort((a,b) => b[b.length-1] - a[a.length-1]);

    const csv = [header,...rows].map(r=>r.join(",")).join("\n");
    const blob = new Blob(["\uFEFF"+csv], { type:"text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href=url; a.download="国家試験対策講座_出席.csv"; a.click();
    URL.revokeObjectURL(url);
    showToast("CSVをダウンロードしました");
  }

  if (loading) return <Spinner />;

  // 集計
  const allNosArr = [...new Set(Object.values(attendance).flatMap(r=>Object.values(r).map(x=>x.studentNo)))];
  const nameMap = {};
  Object.values(attendance).flatMap(r=>Object.values(r)).forEach(r => { nameMap[r.studentNo]=r.name; });
  const countMap = {};
  allNosArr.forEach(no => {
    countMap[no] = SESSION_LABELS.filter((_,i)=>Object.values(attendance[i]||{}).find(r=>r.studentNo===no)).length;
  });
  const sessionCounts = SESSION_LABELS.map((_,i)=>Object.values(attendance[i]||{}).length);
  const fullCount = Object.values(countMap).filter(c=>c===TOTAL_SESSIONS).length;
  const activeIndex = sessionData?.index;
  const activeCode  = sessionData?.code;
  const isActive    = sessionData !== null;

  return (
    <div style={{ minHeight:"100vh", background:"#fafaf8",
      fontFamily:"'Noto Sans JP','Hiragino Kaku Gothic Pro',sans-serif" }}>

      {toast && <Toast msg={toast.msg} type={toast.type} onDone={()=>setToast(null)} />}

      {/* 証明書モーダル */}
      {certModal && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,.5)",zIndex:999,
          display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <div style={{ background:"#fff",borderRadius:20,padding:32,maxWidth:400,width:"100%",
            boxShadow:"0 24px 64px rgba(0,0,0,.2)" }}>
            <div style={{ fontSize:15,fontWeight:800,color:"#1c1917",marginBottom:6 }}>参加証明書を発行</div>
            <div style={{ background:"#fafaf8",border:"1px solid #e7e5e4",borderRadius:12,padding:16,marginBottom:20 }}>
              <div style={{ fontSize:18,fontWeight:900,color:"#1c1917",marginBottom:4 }}>{certModal.name}</div>
              <div style={{ fontSize:12,color:"#a8a29e",marginBottom:8 }}>{certModal.studentNo}</div>
              <Badge count={certModal.count} />
              {certModal.count===TOTAL_SESSIONS && (
                <span style={{ fontSize:12,fontWeight:700,color:"#D97706",marginLeft:8 }}>皆勤賞として発行</span>
              )}
            </div>
            <div style={{ display:"flex",gap:10 }}>
              <button onClick={()=>setCertModal(null)} style={{ all:"unset",cursor:"pointer",
                flex:1,padding:"11px",borderRadius:10,textAlign:"center",
                border:"1px solid #e7e5e4",color:"#78716c",fontSize:13,fontWeight:600 }}>
                キャンセル
              </button>
              <button onClick={()=>{ printCertificate(certModal.name,certModal.studentNo,certModal.count); setCertModal(null); }}
                style={{ all:"unset",cursor:"pointer",flex:2,padding:"11px",borderRadius:10,textAlign:"center",
                  background:"#1c1917",color:"#fafaf8",fontSize:13,fontWeight:800 }}>
                🖨 証明書を印刷
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ヘッダー */}
      <div style={{ background:"#fff",borderBottom:"1px solid #e7e5e4",
        padding:"0 22px",height:52,display:"flex",alignItems:"center",gap:12 }}>
        <div style={{ fontSize:14,fontWeight:800,color:"#1c1917" }}>国家試験対策講座　出席管理</div>
        {isActive && (
          <div style={{ display:"flex",alignItems:"center",gap:6,padding:"3px 12px",borderRadius:99,
            background:"#ecfdf5",border:"1px solid #6ee7b7" }}>
            <span style={{ width:7,height:7,borderRadius:"50%",background:"#10b981",boxShadow:"0 0 6px rgba(16,185,129,.6)" }} />
            <span style={{ fontSize:12,fontWeight:700,color:"#065f46" }}>{SESSION_LABELS[activeIndex]} 受付中</span>
          </div>
        )}
        <div style={{ flex:1 }} />
        {[["dashboard","概要"],["checkin","受付"],["session","回別"],["participants","参加者"]].map(([v,l])=>(
          <button key={v} onClick={()=>setView(v)} style={{
            all:"unset",cursor:"pointer",padding:"5px 12px",borderRadius:7,fontSize:12,fontWeight:600,
            background:view===v?"#1c1917":"transparent",color:view===v?"#fafaf8":"#78716c",transition:"all .15s",
          }}>{l}</button>
        ))}
        <button onClick={doCSV} style={{ all:"unset",cursor:"pointer",padding:"5px 12px",borderRadius:7,
          fontSize:12,fontWeight:600,background:"#fffbeb",color:"#92400e",border:"1px solid #fde68a" }}>
          ↓ CSV
        </button>
        <button onClick={onLogout} style={{ all:"unset",cursor:"pointer",fontSize:12,color:"#a8a29e" }}>ログアウト</button>
      </div>

      <div style={{ padding:22,maxWidth:980,margin:"0 auto" }}>

        {/* ── 概要 ── */}
        {view==="dashboard" && (
          <div style={{ display:"flex",flexDirection:"column",gap:18 }}>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:14 }}>
              {[
                {label:"延べ参加者",val:`${Object.values(attendance).reduce((s,r)=>s+Object.values(r).length,0)}名`,sub:"全回合計"},
                {label:"ユニーク参加者",val:`${allNosArr.length}名`,sub:"実人数"},
                {label:"皆勤（全6回）",val:`${fullCount}名`,sub:"🏆 皆勤賞対象",c:"#D97706"},
              ].map(card=>(
                <div key={card.label} style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:14,padding:"16px 18px" }}>
                  <div style={{ fontSize:10,color:"#a8a29e",fontWeight:700,marginBottom:4 }}>{card.label}</div>
                  <div style={{ fontSize:26,fontWeight:900,color:card.c||"#1c1917" }}>{card.val}</div>
                  <div style={{ fontSize:10,color:"#d6d3d1",marginTop:2 }}>{card.sub}</div>
                </div>
              ))}
            </div>
            <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:14 }}>
              <div style={{ padding:"13px 18px",borderBottom:"1px solid #f5f5f4",display:"flex",alignItems:"center",justifyContent:"space-between" }}>
                <span style={{ fontSize:13,fontWeight:700 }}>回別　受付管理</span>
                {isActive && (
                  <button onClick={stopSession} style={{ all:"unset",cursor:"pointer",
                    padding:"5px 14px",borderRadius:7,background:"#fef2f2",color:"#dc2626",
                    fontSize:12,fontWeight:700,border:"1px solid #fca5a5" }}>受付を終了する</button>
                )}
              </div>
              <div style={{ padding:16,display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12 }}>
                {SESSION_LABELS.map((label,i)=>{
                  const cnt = sessionCounts[i];
                  const live = isActive && activeIndex===i;
                  return (
                    <div key={i} style={{ borderRadius:12,border:`2px solid ${live?"#10b981":"#f5f5f4"}`,
                      background:live?"#f0fdf4":"#fafaf8",padding:"16px",position:"relative" }}>
                      {live && (
                        <div style={{ position:"absolute",top:10,right:10,display:"flex",alignItems:"center",gap:4 }}>
                          <span style={{ width:6,height:6,borderRadius:"50%",background:"#10b981",boxShadow:"0 0 6px rgba(16,185,129,.6)" }} />
                          <span style={{ fontSize:10,fontWeight:700,color:"#10b981" }}>受付中</span>
                        </div>
                      )}
                      <div style={{ fontSize:13,fontWeight:800,color:"#1c1917",marginBottom:4 }}>{label}</div>
                      <div style={{ fontSize:28,fontWeight:900,color:live?"#10b981":"#1c1917",marginBottom:12 }}>
                        {cnt}<span style={{ fontSize:14,fontWeight:600,color:"#a8a29e" }}>名</span>
                      </div>
                      {live && activeCode && (
                        <div style={{ marginBottom:12,padding:"10px",borderRadius:10,background:"#1c1917",textAlign:"center" }}>
                          <div style={{ fontSize:9,color:"#57534e",fontWeight:700,letterSpacing:2,marginBottom:3 }}>コード</div>
                          <div style={{ fontSize:32,fontWeight:900,color:"#fbbf24",letterSpacing:8 }}>{activeCode}</div>
                          <div style={{ fontSize:9,color:"#57534e",marginTop:3 }}>{timer}秒で自動更新</div>
                          <div style={{ marginTop:5,height:3,borderRadius:2,background:"#292524",overflow:"hidden" }}>
                            <div style={{ height:"100%",width:`${(timer/CODE_DURATION)*100}%`,background:"#fbbf24",transition:"width 1s linear" }} />
                          </div>
                        </div>
                      )}
                      {!live ? (
                        <button onClick={()=>startSession(i)} style={{ all:"unset",cursor:"pointer",width:"100%",
                          boxSizing:"border-box",padding:"8px",borderRadius:8,textAlign:"center",
                          background:"#1c1917",color:"#fafaf8",fontSize:12,fontWeight:700 }}
                          onMouseOver={e=>e.currentTarget.style.opacity=".8"}
                          onMouseOut={e=>e.currentTarget.style.opacity="1"}>
                          受付を開始する
                        </button>
                      ) : (
                        <button onClick={()=>setView("session")} style={{ all:"unset",cursor:"pointer",width:"100%",
                          boxSizing:"border-box",padding:"8px",borderRadius:8,textAlign:"center",
                          background:"rgba(16,185,129,.1)",color:"#065f46",fontSize:12,fontWeight:700,
                          border:"1px solid #6ee7b7" }}>
                          参加者を見る →
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── 受付画面（大きなコード表示） ── */}
        {view==="checkin" && (
          <div style={{ display:"flex",flexDirection:"column",alignItems:"center",gap:20,paddingTop:20 }}>
            {!isActive ? (
              <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:20,padding:48,textAlign:"center" }}>
                <div style={{ fontSize:48,marginBottom:16 }}>⏸</div>
                <div style={{ fontSize:18,fontWeight:700,color:"#1c1917",marginBottom:8 }}>現在受付中の回がありません</div>
                <div style={{ fontSize:13,color:"#a8a29e",marginBottom:24 }}>「概要」から受付を開始してください</div>
                <button onClick={()=>setView("dashboard")} style={{ all:"unset",cursor:"pointer",
                  padding:"10px 28px",borderRadius:10,background:"#1c1917",color:"#fff",fontSize:13,fontWeight:700 }}>
                  概要へ →
                </button>
              </div>
            ) : (
              <>
                <div style={{ background:"#1c1917",borderRadius:24,padding:"40px 60px",textAlign:"center",
                  width:"100%",maxWidth:500,boxShadow:"0 8px 40px rgba(0,0,0,.2)" }}>
                  <div style={{ fontSize:12,color:"#57534e",fontWeight:700,letterSpacing:3,marginBottom:12 }}>
                    出席コード · {SESSION_LABELS[activeIndex]}
                  </div>
                  <div style={{ fontSize:80,fontWeight:900,color:"#fbbf24",letterSpacing:20,fontVariantNumeric:"tabular-nums" }}>
                    {activeCode}
                  </div>
                  <div style={{ fontSize:13,color:"#78716c",marginTop:12 }}>{timer}秒で自動更新</div>
                  <div style={{ marginTop:10,height:4,borderRadius:2,background:"#292524",overflow:"hidden" }}>
                    <div style={{ height:"100%",width:`${(timer/CODE_DURATION)*100}%`,background:"#fbbf24",transition:"width 1s linear" }} />
                  </div>
                </div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,width:"100%",maxWidth:500 }}>
                  {[
                    {label:"参加者数",val:sessionCounts[activeIndex],c:"#10b981"},
                    {label:"コード更新まで",val:`${timer}秒`,c:"#f59e0b"},
                  ].map(s=>(
                    <div key={s.label} style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:12,padding:"14px",textAlign:"center" }}>
                      <div style={{ fontSize:11,color:"#a8a29e" }}>{s.label}</div>
                      <div style={{ fontSize:28,fontWeight:900,color:s.c }}>{s.val}</div>
                    </div>
                  ))}
                </div>
                <button onClick={stopSession} style={{ all:"unset",cursor:"pointer",
                  padding:"10px 28px",borderRadius:10,background:"#fef2f2",color:"#dc2626",
                  fontSize:13,fontWeight:700,border:"1px solid #fca5a5" }}>
                  受付を終了する
                </button>
              </>
            )}
          </div>
        )}

        {/* ── 回別一覧 ── */}
        {view==="session" && (
          <div style={{ display:"flex",flexDirection:"column",gap:16 }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,flexWrap:"wrap" }}>
              {SESSION_LABELS.map((l,i)=>(
                <button key={i} onClick={()=>setViewSession(i)} style={{
                  all:"unset",cursor:"pointer",padding:"5px 14px",borderRadius:7,fontSize:12,fontWeight:600,
                  background:viewSession===i?"#1c1917":"transparent",
                  color:viewSession===i?"#fafaf8":"#a8a29e",
                  border:viewSession===i?"none":"1px solid #e7e5e4",
                }}>{l}</button>
              ))}
            </div>
            <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:14,overflow:"hidden" }}>
              <div style={{ padding:"13px 18px",borderBottom:"1px solid #f5f5f4",fontSize:13,fontWeight:700 }}>
                {SESSION_LABELS[viewSession]}　参加者一覧
                <span style={{ fontSize:12,color:"#a8a29e",fontWeight:400,marginLeft:8 }}>
                  {Object.values(attendance[viewSession]||{}).length}名
                </span>
              </div>
              {Object.values(attendance[viewSession]||{}).length===0 ? (
                <div style={{ padding:40,textAlign:"center",color:"#d6d3d1",fontSize:13 }}>まだ参加者がいません</div>
              ) : (
                <table style={{ width:"100%",borderCollapse:"collapse" }}>
                  <thead>
                    <tr style={{ background:"#fafaf8" }}>
                      {["#","学籍番号","氏名","登録時刻",""].map(h=>(
                        <th key={h} style={{ padding:"9px 14px",fontSize:10,fontWeight:700,color:"#a8a29e",textAlign:"left",borderBottom:"1px solid #f5f5f4" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(attendance[viewSession]||{}).map(([key,r],i)=>(
                      <tr key={key} style={{ borderBottom:"1px solid #fafaf8" }}
                        onMouseOver={e=>e.currentTarget.style.background="#fafaf8"}
                        onMouseOut={e=>e.currentTarget.style.background=""}>
                        <td style={{ padding:"9px 14px",fontSize:11,color:"#d6d3d1" }}>{i+1}</td>
                        <td style={{ padding:"9px 14px",fontSize:11,color:"#a8a29e" }}>{r.studentNo}</td>
                        <td style={{ padding:"9px 14px",fontSize:13,fontWeight:600 }}>{r.name}</td>
                        <td style={{ padding:"9px 14px",fontSize:11,color:"#a8a29e" }}>{r.time}</td>
                        <td style={{ padding:"9px 14px" }}>
                          <button onClick={()=>removeRecord(viewSession,key)} style={{ all:"unset",cursor:"pointer",fontSize:11,color:"#fca5a5",fontWeight:600 }}>削除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* ── 参加者一覧・証明書 ── */}
        {view==="participants" && (
          <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
            <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between" }}>
              <div style={{ fontSize:13,fontWeight:700 }}>参加者一覧　·　証明書発行</div>
              <div style={{ fontSize:12,color:"#a8a29e" }}>クリックで証明書を発行</div>
            </div>
            {allNosArr.length===0 ? (
              <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:14,
                padding:48,textAlign:"center",color:"#d6d3d1",fontSize:13 }}>
                まだ参加者がいません
              </div>
            ) : (
              <>
                <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                  {allNosArr.sort((a,b)=>countMap[b]-countMap[a]).map(no=>{
                    const n=nameMap[no]||"";
                    const cnt=countMap[no];
                    const isKaiken=cnt===TOTAL_SESSIONS;
                    return (
                      <div key={no} style={{ background:isKaiken?"#fffbeb":"#fff",
                        border:`1px solid ${isKaiken?"#fde68a":"#e7e5e4"}`,
                        borderRadius:14,padding:"14px 18px",display:"flex",alignItems:"center",gap:14 }}>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:15,fontWeight:800,color:"#1c1917",marginBottom:2 }}>
                            {isKaiken&&<span style={{ marginRight:6 }}>🏆</span>}{n}
                          </div>
                          <div style={{ fontSize:11,color:"#a8a29e" }}>{no}</div>
                        </div>
                        <div style={{ display:"flex",gap:5,alignItems:"center" }}>
                          {SESSION_LABELS.map((_,i)=>{
                            const present=!!Object.values(attendance[i]||{}).find(r=>r.studentNo===no);
                            return (
                              <div key={i} style={{ width:10,height:10,borderRadius:"50%",
                                background:present?"#10b981":"#e7e5e4",
                                boxShadow:present?"0 0 4px rgba(16,185,129,.4)":"none" }} />
                            );
                          })}
                        </div>
                        <Badge count={cnt} />
                        <button onClick={()=>setCertModal({name:n,studentNo:no,count:cnt})} style={{
                          all:"unset",cursor:"pointer",padding:"8px 16px",borderRadius:9,
                          background:isKaiken?"#D97706":"#1c1917",color:"#fff",
                          fontSize:12,fontWeight:700,whiteSpace:"nowrap",
                        }}
                          onMouseOver={e=>e.currentTarget.style.opacity=".85"}
                          onMouseOut={e=>e.currentTarget.style.opacity="1"}>
                          {isKaiken?"🏆 皆勤賞":"📄 証明書"}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div style={{ background:"#fff",border:"1px solid #e7e5e4",borderRadius:14,padding:"14px 18px",
                  display:"flex",alignItems:"center",justifyContent:"space-between" }}>
                  <div>
                    <div style={{ fontSize:13,fontWeight:700,color:"#1c1917" }}>一括印刷</div>
                    <div style={{ fontSize:11,color:"#a8a29e" }}>全参加者の証明書を順番に印刷</div>
                  </div>
                  <button onClick={()=>{
                    allNosArr.sort((a,b)=>countMap[b]-countMap[a]).forEach((no,i)=>{
                      setTimeout(()=>printCertificate(nameMap[no],no,countMap[no]),i*600);
                    });
                    showToast(`${allNosArr.length}名分の証明書を開きます`);
                  }} style={{ all:"unset",cursor:"pointer",padding:"9px 20px",borderRadius:9,
                    background:"#1c1917",color:"#fff",fontSize:13,fontWeight:700 }}>
                    🖨 全員分を印刷
                  </button>
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// ══════════════════════════════════════════════
// ROOT
// ══════════════════════════════════════════════
export default function App() {
  const [mode, setMode] = useState("select");
  return (
    <>
      {mode==="select"        && <ModeSelect onSelect={setMode} />}
      {mode==="student"       && <StudentCheckin onBack={()=>setMode("select")} />}
      {mode==="teacher-login" && <PinLogin onSuccess={()=>setMode("teacher")} onBack={()=>setMode("select")} />}
      {mode==="teacher"       && <TeacherPanel onLogout={()=>setMode("select")} />}
    </>
  );
}
