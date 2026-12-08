import React, { useEffect, useRef, useState } from "react";
import { configured, supabase } from "./supabase";

const clean = (s) => (s || "").trim();
const fmt = (d) => new Date(d).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});
const initials = (s) => (s || "?").slice(0,1).toUpperCase();

export default function App() {
  const [room, setRoom] = useState(localStorage.getItem("room") || "");
  const [name, setName] = useState(localStorage.getItem("player") || "");
  const [joined, setJoined] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [tab, setTab] = useState("game");
  const [kind, setKind] = useState("truth");
  const [prompt, setPrompt] = useState("");
  const [history, setHistory] = useState([]);
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState("");
  const [notice, setNotice] = useState("");
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [active, setActive] = useState(null);
  const mediaRecorder = useRef(null);
  const chunks = useRef([]);
  const chatEnd = useRef(null);
  const [pendingAudio, setPendingAudio] = useState(null);

  useEffect(() => { chatEnd.current?.scrollIntoView({behavior:"smooth"}); }, [chat]);

  async function joinRoom(e) {
    e?.preventDefault();
    if (!clean(name) || !clean(room)) return setNotice("Enter your display name and room code.");
    if (!configured) return setNotice("Connect Supabase first. See SETUP.md.");
    const { data, error } = await supabase.from("rooms").select("id, code").eq("code", clean(room).toUpperCase()).maybeSingle();
    if (error || !data) return setNotice("Room not found. Create it in Supabase using the setup instructions, or check the code.");
    const { error: memberError } = await supabase.from("room_members").upsert({room_id:data.id, player_name:clean(name)}, {onConflict:"room_id,player_name"});
    if (memberError) return setNotice(memberError.message);
    setRoomId(data.id); setJoined(true); localStorage.setItem("room", clean(room).toUpperCase()); localStorage.setItem("player", clean(name));
    setNotice("");
    await loadRoom(data.id);
  }

  async function loadRoom(id) {
    const [p,c] = await Promise.all([
      supabase.from("prompts").select("*").eq("room_id",id).order("created_at",{ascending:false}).limit(100),
      supabase.from("chat_messages").select("*").eq("room_id",id).order("created_at",{ascending:true}).limit(200)
    ]);
    if (!p.error) setHistory(p.data || []);
    if (!c.error) setChat(c.data || []);
  }

  useEffect(() => {
    if (!joined || !roomId) return;
    const channel = supabase.channel("room-"+roomId)
      .on("postgres_changes",{event:"*",schema:"public",table:"prompts",filter:`room_id=eq.${roomId}`},()=>loadRoom(roomId))
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"chat_messages",filter:`room_id=eq.${roomId}`},payload=>setChat(old=>old.some(x=>x.id===payload.new.id)?old:[...old,payload.new]))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [joined, roomId]);

  async function sendPrompt(e) {
    e?.preventDefault();
    if (!clean(prompt)) return;
    const {error} = await supabase.from("prompts").insert({room_id:roomId, sender: name, kind, prompt:clean(prompt), status:"pending"});
    if (error) return setNotice(error.message);
    setPrompt(""); setNotice("Prompt sent. Both players can see it in shared history.");
  }

  async function sendChat(e) {
    e?.preventDefault();
    if (!clean(chatText)) return;
    const {error} = await supabase.from("chat_messages").insert({room_id:roomId, sender:name, message:clean(chatText)});
    if (error) return setNotice(error.message);
    setChatText("");
  }

  async function answerPrompt(e) {
    e?.preventDefault();
    if (!active) return;
    const {error} = await supabase.from("prompts").update({answer:clean(answerText), answer_audio_url:pendingAudio, status:"answered", answered_by:name}).eq("id",active.id);
    if (error) return setNotice(error.message);
    setActive(null); setAnswerText(""); setPendingAudio(null); setAudioUrl(""); setNotice("Answer saved to shared history.");
  }

  async function skipPrompt(item) {
    const {error} = await supabase.from("prompts").update({status:"skipped"}).eq("id",item.id);
    if (error) setNotice(error.message);
    else { setActive(null); setNotice("Skipped. No points or penalty."); }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      const mr = new MediaRecorder(stream); chunks.current = [];
      mr.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
      mr.onstop = async () => {
        const blob = new Blob(chunks.current,{type:mr.mimeType || "audio/webm"});
        const file = new File([blob],`answer-${Date.now()}.webm`,{type:blob.type});
        const path = `${roomId}/${Date.now()}-${Math.random().toString(36).slice(2)}.webm`;
        const {error} = await supabase.storage.from("voice-answers").upload(path,file,{contentType:file.type});
        stream.getTracks().forEach(t=>t.stop());
        if (error) { setNotice("Audio upload failed: "+error.message); return; }
        const {data} = supabase.storage.from("voice-answers").getPublicUrl(path);
        setPendingAudio(data.publicUrl); setAudioUrl(URL.createObjectURL(blob)); setNotice("Voice answer recorded.");
      };
      mediaRecorder.current = mr; mr.start(); setRecording(true);
    } catch { setNotice("Microphone permission was denied or recording is unavailable in this browser."); }
  }
  function stopRecording() { mediaRecorder.current?.stop(); setRecording(false); }

  if (!joined) return <main className="landing">
    <div className="glow"></div><section className="join-card">
      <div className="eyebrow">A PRIVATE SPACE FOR TWO</div><h1>Two of Us<span> ✦</span></h1>
      <p className="sub">Truth, dares, messages and little moments — together, even from different places.</p>
      {!configured && <div className="warning">Supabase is not connected yet. Add your project keys and follow SETUP.md before joining.</div>}
      <form onSubmit={joinRoom} className="join-form">
        <label>Your display name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Jay or Sunaina" autoComplete="nickname" required/></label>
        <label>Private room code<input value={room} onChange={e=>setRoom(e.target.value.toUpperCase())} placeholder="e.g. JAY-SUNAINA" autoCapitalize="characters" required/></label>
        <button className="primary" disabled={!configured}>Enter our room <span>→</span></button>
      </form>
      {notice && <p className="notice" role="status">{notice}</p>}
      <p className="fine">Use the same room code on both phones. Room access is controlled by the database policies in the setup guide.</p>
    </section>
  </main>;

  const pending = history.filter(x=>x.status==="pending");
  const recent = history.slice(0,30);

  return <main className="app-shell">
    <header className="topbar"><div><div className="eyebrow">YOUR PRIVATE ROOM</div><strong>Two of Us <span>✦</span></strong></div><div className="room-pill">ROOM {room}</div></header>
    <nav className="tabs" aria-label="Main navigation">
      {["game","history","chat"].map(t=><button key={t} className={tab===t?"tab active":"tab"} onClick={()=>setTab(t)}>{t==="game"?"Truth & Dare":t==="history"?"Shared history":"Chat"}{t==="chat" && chat.length>0 ? <i>{chat.length}</i>:null}</button>)}
    </nav>
    {notice && <div className="toast" role="status">{notice}<button aria-label="Dismiss notice" onClick={()=>setNotice("")}>×</button></div>}
    {tab==="game" && <div className="content">
      <section className="hero"><div className="eyebrow">A LITTLE CLOSER, EVERY ROUND</div><h1>Pick a moment.<br/><em>Make it yours.</em></h1><p>Send your own Truth or Dare. Skipping is always allowed — no points lost, no pressure.</p></section>
      <div className="game-grid">
        <section className="panel compose">
          <div className="panel-head"><div><div className="eyebrow">WRITE YOUR OWN</div><h2>Send a prompt</h2></div><span className="spark">✧</span></div>
          <div className="choice-row"><button className={kind==="truth"?"choice selected":"choice"} onClick={()=>setKind("truth")}>♡ Truth</button><button className={kind==="dare"?"choice selected":"choice"} onClick={()=>setKind("dare")}>✦ Dare</button></div>
          <form onSubmit={sendPrompt}>
            <label className="sr-only" htmlFor="prompt">Write a custom prompt</label>
            <textarea id="prompt" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={kind==="truth"?"Ask something honest, sweet or unexpected…":"Suggest a fun, comfortable challenge…"} maxLength={500} required/>
            <div className="form-foot"><small>{prompt.length}/500</small><button className="primary" type="submit">Send to partner ↗</button></div>
          </form>
          <p className="hint">Both of you can see every sent prompt and its answer in Shared history.</p>
        </section>
        <section className="panel queue">
          <div className="panel-head"><div><div className="eyebrow">YOUR TURN</div><h2>Waiting for you</h2></div><span className="count">{pending.length}</span></div>
          {pending.length===0?<div className="empty"><span>♡</span><p>No prompts waiting.</p><small>Send one to start the fun.</small></div>:pending.map(item=><article className="queue-item" key={item.id}><div className="meta"><span className="type">{item.kind}</span><small>From {item.sender} · {fmt(item.created_at)}</small></div><p>{item.prompt}</p><div className="actions"><button className="secondary" onClick={()=>{setActive(item);setAnswerText("");setTab("game");}}>Answer</button><button className="text-btn" onClick={()=>skipPrompt(item)}>Skip · no penalty</button></div></article>)}
        </section>
      </div>
      {active && <section className="panel answer-panel"><div className="panel-head"><div><div className="eyebrow">YOUR RESPONSE</div><h2>{active.kind==="truth"?"Your truth":"Your dare response"}</h2></div><button className="text-btn" onClick={()=>setActive(null)}>Close ×</button></div><blockquote>{active.prompt}</blockquote><form onSubmit={answerPrompt}><label htmlFor="answer">Type your answer</label><textarea id="answer" value={answerText} onChange={e=>setAnswerText(e.target.value)} placeholder="Write your answer…" maxLength={2000}/><div className="record-row"><button type="button" className="secondary" onClick={recording?stopRecording:startRecording}>{recording?"Stop recording":"Record voice answer"}</button>{audioUrl && <audio controls src={audioUrl}/>}</div><button className="primary" type="submit" disabled={!clean(answerText)&&!pendingAudio}>Save answer ↗</button></form></section>}
    </div>}
    {tab==="history" && <div className="content"><div className="section-title"><div className="eyebrow">VISIBLE TO BOTH PLAYERS</div><h1>Shared history</h1><p>Every custom prompt, answer and skip is visible to both of you.</p></div>{recent.length===0?<div className="panel empty"><span>✧</span><p>Your shared story starts here.</p></div>:<div className="history-list">{recent.map(item=><article className="panel history-item" key={item.id}><div className="meta"><span className="type">{item.kind}</span><small>{item.sender} · {new Date(item.created_at).toLocaleString()}</small><span className={"status "+item.status}>{item.status}</span></div><p className="prompt-text">{item.prompt}</p>{item.status==="answered"&&<div className="answer-box"><small>ANSWER · {item.answered_by || "Player"}</small>{item.answer&&<p>{item.answer}</p>}{item.answer_audio_url&&<audio controls src={item.answer_audio_url}/>}</div>}</article>)}</div>}</div>}
    {tab==="chat" && <div className="chat-layout"><div className="section-title"><div className="eyebrow">JUST BETWEEN YOU TWO</div><h1>Say anything.</h1><p>Live text chat for both players in this room.</p></div><section className="panel chat-panel"><div className="chat-messages" aria-live="polite">{chat.length===0?<div className="empty"><span>♡</span><p>Start the conversation.</p></div>:chat.map(m=><div className={m.sender===name?"message mine":"message"} key={m.id}><div className="message-name">{m.sender}</div><div className="bubble">{m.message}</div><time>{fmt(m.created_at)}</time></div>)}<div ref={chatEnd}/></div><form className="chat-compose" onSubmit={sendChat}><label className="sr-only" htmlFor="chat-input">Message</label><input id="chat-input" value={chatText} onChange={e=>setChatText(e.target.value)} placeholder="Write a message…" maxLength={2000}/><button className="primary" disabled={!clean(chatText)}>Send ↗</button></form></section></div>}
    <footer className="footer">Made for two · Be kind, keep it consensual, and skip anything uncomfortable.</footer>
  </main>;
}
