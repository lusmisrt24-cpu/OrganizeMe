

import AIAssistant from './AIAssistant'
import { useEffect, useState, useRef } from 'react'
import {
  Bell, CalendarDays, Check, CheckCircle2, Circle, Clock3, GraduationCap,
  LayoutDashboard, LogOut, Plus, Sparkles, Trash2, X, BookHeart,
  LockKeyhole, Search, Pencil, Save, ArrowLeft, Heart, ChevronLeft,
  ChevronRight, BookOpen, ClipboardCheck
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Something went wrong.')
  return data
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const pad = value => String(value).padStart(2, '0')
const isoDate = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`
const prettyDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'}) : ''

function PageHeader({ eyebrow, title, subtitle }) {
  return <header className="topbar feature-topbar"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{subtitle && <p className="muted feature-subtitle">{subtitle}</p>}</div></header>
}

function CalendarPage() {
  const [events, setEvents] = useState([])
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selected, setSelected] = useState(isoDate(new Date()))
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({title:'',date:isoDate(new Date()),time:'',type:'Personal',details:''})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    try {
      const d = await api('/calendar/events')
      setEvents(d.events || [])
      setError('')
    } catch(e) {
      setError(e.message)
    }
  }

  useEffect(() => { load() }, [])

  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (firstDay.getDay()+6)%7
  const days = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate()
  const cells = [...Array(offset).fill(null), ...Array.from({length:days},(_,i)=>i+1)]
  while(cells.length%7) cells.push(null)

  const dayEvents = events.filter(e => e.date === selected)
  const monthName = month.toLocaleDateString('en-IN',{month:'long',year:'numeric'})

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/calendar/events',{method:'POST',body:JSON.stringify(form)})
      setShowForm(false)
      setForm({title:'',date:selected,time:'',type:'Personal',details:''})
      await load()
    } catch(err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(ev) {
    if(ev.source !== 'event') return
    if(!window.confirm('Delete this calendar event?')) return
    try {
      await api(`/calendar/events/${ev.source_id}`,{method:'DELETE'})
      await load()
    } catch(err) {
      setError(err.message)
    }
  }

  return (
    <section className="feature-page">
      <PageHeader eyebrow="YOUR MONTH, AT A GLANCE" title="My Calendar" subtitle="All your important dates in one gentle little space." />
      {error && <div className="notice-error">{error}</div>}

      <section className="panel calendar-panel">
        <div className="calendar-heading">
          <button className="soft-icon-button" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={18}/></button>
          <h3>{monthName}</h3>
          <button className="soft-icon-button" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={18}/></button>
          <button className="text-button" onClick={()=>{setMonth(new Date(new Date().getFullYear(),new Date().getMonth(),1));setSelected(isoDate(new Date()))}}>Today</button>
        </div>

        <div className="calendar-grid">
          {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div className="calendar-weekday" key={d}>{d}</div>)}
          {cells.map((day,i)=>{
            const date = day ? isoDate(new Date(month.getFullYear(),month.getMonth(),day)) : ''
            const count = events.filter(ev=>ev.date===date).length
            return (
              <button key={i} disabled={!day} className={`calendar-day ${date===selected?'active':''} ${date===isoDate(new Date())?'today':''} ${count?'has-events':''}`} onClick={()=>setSelected(date)}>
                <span>{day||''}</span>
                {count>0&&<i>{count>3?'3+':count}</i>}
              </button>
            )
          })}
        </div>

        <div className="calendar-legend"><span><i/> Dates with events</span><span className="muted">Select a date to see what's planned</span></div>
      </section>

      <section className="panel selected-day-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">YOUR SELECTED DAY</p><h3>{prettyDate(selected)}</h3></div>
          <button className="primary-button" onClick={()=>{setForm(f=>({...f,date:selected}));setShowForm(!showForm)}}><Plus size={16}/> Add event</button>
        </div>

        {showForm&&(
          <form className="feature-form" onSubmit={save}>
            <input placeholder="Event title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/>
            <div className="feature-form-row">
              <input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required/>
              <input type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/>
              <select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
                <option>Personal</option><option>College</option><option>Assignment</option><option>Practical</option><option>Other</option>
              </select>
            </div>
            <input placeholder="A little note (optional)" value={form.details} onChange={e=>setForm({...form,details:e.target.value})}/>
            <div className="feature-actions">
              <button className="primary-button" disabled={busy}>{busy?'Saving…':'Save event'}</button>
              <button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="event-list">
          {dayEvents.length===0 ? (
            <div className="empty-state"><div className="empty-icon">✿</div><strong>A clear day, a little breathing room.</strong><span>No events for this date yet.</span></div>
          ) : dayEvents.map(ev=>(
            <article className="event-row" key={ev.id}>
              <span className={`event-dot ${ev.type.toLowerCase()}`}/>
              <div className="event-copy"><strong>{ev.title}</strong><small>{ev.time||'Any time'} · {ev.type}{ev.details?` · ${ev.details}`:''}</small></div>
              {ev.source==='event' ? <button className="icon-button" onClick={()=>remove(ev)} aria-label="Delete event"><Trash2 size={15}/></button> : <span className="source-label">{ev.source==='task'?'Task':ev.source==='exam'?'Exam':'Reminder'}</span>}
            </article>
          ))}
        </div>
      </section>
    </section>
  )
}

function SchedulePage() {
  const [items,setItems] = useState([])
  const [form,setForm] = useState({day_of_week:'0',subject:'',start_time:'09:00',end_time:'10:00',room:''})
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)

  async function load() {
    try {
      const d = await api('/schedule')
      setItems(d.items||[])
      setError('')
    } catch(e) {
      setError(e.message)
    }
  }

  useEffect(()=>{load()},[])

  async function add(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/schedule',{method:'POST',body:JSON.stringify({...form,day_of_week:Number(form.day_of_week)})})
      setForm({...form,subject:'',room:''})
      await load()
    } catch(err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    try {
      await api(`/schedule/${id}`,{method:'DELETE'})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  return (
    <section className="feature-page">
      <PageHeader eyebrow="YOUR WEEKLY ROUTINE" title="My Schedule" subtitle="Build your Monday-to-Saturday college timetable."/>
      {error&&<div className="notice-error">{error}</div>}

      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">ADD A CLASS</p><h3>New timetable slot</h3></div><CalendarDays size={20} className="soft-icon"/></div>
        <form className="feature-form" onSubmit={add}>
          <div className="feature-form-row">
            <select value={form.day_of_week} onChange={e=>setForm({...form,day_of_week:e.target.value})}>{WEEKDAYS.map((d,i)=><option value={i} key={d}>{d}</option>)}</select>
            <input placeholder="Subject / class" value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} required/>
            <input placeholder="Room (optional)" value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/>
          </div>
          <div className="feature-form-row">
            <label>Starts<input type="time" value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})} required/></label>
            <label>Ends<input type="time" value={form.end_time} onChange={e=>setForm({...form,end_time:e.target.value})} required/>
            </label>
            <button className="primary-button" disabled={busy}><Plus size={16}/> {busy?'Adding…':'Add to timetable'}</button>
          </div>
        </form>
      </section>

      <div className="week-grid">
        {WEEKDAYS.map((day,i)=>(
          <section className="panel week-day-card" key={day}>
            <div className="week-day-title"><h3>{day}</h3><span>{items.filter(x=>x.day_of_week===i).length} classes</span></div>
            {items.filter(x=>x.day_of_week===i).length===0 ? <p className="muted day-empty">No classes added.</p> : items.filter(x=>x.day_of_week===i).map(item=>(
              <article className="class-slot" key={item.id}>
                <div className="class-time">{item.start_time} – {item.end_time}</div>
                <strong>{item.subject}</strong>
                {item.room&&<small>{item.room}</small>}
                <button className="icon-button" onClick={()=>remove(item.id)} aria-label="Remove class"><Trash2 size={14}/></button>
              </article>
            ))}
          </section>
        ))}
      </div>
    </section>
  )
}

function AcademicsPage() {
  const [subjects,setSubjects] = useState([])
  const [subjectName,setSubjectName] = useState('')
  const [subjectCode,setSubjectCode] = useState('')
  const [topicForms,setTopicForms] = useState({})
  const [examForms,setExamForms] = useState({})
  const [selectedSubject,setSelectedSubject] = useState('')
  const [attendanceDate,setAttendanceDate] = useState(isoDate(new Date()))
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)

  async function load() {
    try {
      const d = await api('/academics')
      setSubjects(d.subjects||[])
      setError('')
    } catch(e) {
      setError(e.message)
    }
  }

  useEffect(()=>{load()},[])

  async function addSubject(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/academics/subjects',{method:'POST',body:JSON.stringify({name:subjectName,code:subjectCode})})
      setSubjectName('')
      setSubjectCode('')
      await load()
    } catch(e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function addTopic(e,id) {
    e.preventDefault()
    const title = topicForms[id]||''
    if(!title.trim()) return
    try {
      await api('/academics/topics',{method:'POST',body:JSON.stringify({subject_id:id,title})})
      setTopicForms({...topicForms,[id]:''})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function toggleTopic(topic) {
    try {
      await api(`/academics/topics/${topic.id}`,{method:'PATCH',body:JSON.stringify({completed:!topic.completed})})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function addExam(e,id) {
    e.preventDefault()
    const f = examForms[id]||{}
    try {
      await api('/academics/exams',{method:'POST',body:JSON.stringify({subject_id:id,title:f.title,exam_date:f.date})})
      setExamForms({...examForms,[id]:{title:'',date:''}})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function attendance(id,status) {
    try {
      await api('/academics/attendance',{method:'POST',body:JSON.stringify({subject_id:id,class_date:attendanceDate,status})})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function removeSubject(id) {
    if(!window.confirm('Delete this subject and its syllabus, exams and attendance?')) return
    try {
      await api(`/academics/subjects/${id}`,{method:'DELETE'})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function removeTopic(id) {
    try {
      await api(`/academics/topics/${id}`,{method:'DELETE'})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  async function removeExam(id) {
    try {
      await api(`/academics/exams/${id}`,{method:'DELETE'})
      await load()
    } catch(e) {
      setError(e.message)
    }
  }

  return (
    <section className="feature-page">
      <PageHeader eyebrow="YOUR LEARNING, YOUR PROGRESS" title="Academics" subtitle="Track subjects, syllabus progress, exams and attendance."/>
      {error&&<div className="notice-error">{error}</div>}

      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">YOUR SUBJECTS</p><h3>Add a subject</h3></div><GraduationCap size={21} className="soft-icon"/></div>
        <form className="feature-form feature-form-row" onSubmit={addSubject}>
          <input placeholder="Subject name" value={subjectName} onChange={e=>setSubjectName(e.target.value)} required/>
          <input placeholder="Subject code (optional)" value={subjectCode} onChange={e=>setSubjectCode(e.target.value)}/>
          <button className="primary-button" disabled={busy}><Plus size={16}/> Add subject</button>
        </form>
      </section>

      {subjects.length===0 ? (
        <section className="panel empty-state"><div className="empty-icon">✿</div><strong>Your academic space is ready.</strong><span>Add your first subject to start tracking your syllabus.</span></section>
      ) : (
        <div className="subject-grid">
          {subjects.map(subject=>{
            const total=subject.topics.length
            const done=subject.topics.filter(t=>t.completed).length
            const pct=total?Math.round(done*100/total):0
            return (
              <section className="panel subject-card" key={subject.id}>
                <div className="subject-card-head">
                  <div><p className="eyebrow">{subject.code||'SUBJECT'}</p><h3>{subject.name}</h3></div>
                  <button className="icon-button" onClick={()=>removeSubject(subject.id)} aria-label="Delete subject"><Trash2 size={15}/></button>
                </div>
                <div className="syllabus-progress">
                  <div><span>Syllabus progress</span><strong>{pct}%</strong></div>
                  <div className="progress-track"><i style={{width:`${pct}%`}}/></div>
                </div>

                <form className="inline-add-form" onSubmit={e=>addTopic(e,subject.id)}>
                  <input placeholder="Add a syllabus topic" value={topicForms[subject.id]||''} onChange={e=>setTopicForms({...topicForms,[subject.id]:e.target.value})}/>
                  <button className="soft-icon-button" aria-label="Add topic"><Plus size={16}/></button>
                </form>

                <div className="topic-list">
                  {subject.topics.map(topic=>(
                    <div className={`topic-row ${topic.completed?'done':''}`} key={topic.id}>
                      <label><input type="checkbox" checked={Boolean(topic.completed)} onChange={()=>toggleTopic(topic)}/><span>{topic.title}</span></label>
                      <button className="icon-button" onClick={()=>removeTopic(topic.id)} aria-label="Delete topic"><X size={13}/></button>
                    </div>
                  ))}
                  {!total&&<small className="muted">Add topics to see your progress.</small>}
                </div>

                <div className="subsection-label">EXAMS</div>
                <form className="inline-exam-form" onSubmit={e=>addExam(e,subject.id)}>
                  <input placeholder="Exam name" value={(examForms[subject.id]||{}).title||''} onChange={e=>setExamForms({...examForms,[subject.id]:{...(examForms[subject.id]||{}),title:e.target.value}})} required/>
                  <input type="date" value={(examForms[subject.id]||{}).date||''} onChange={e=>setExamForms({...examForms,[subject.id]:{...(examForms[subject.id]||{}),date:e.target.value}})} required/>
                  <button className="soft-icon-button" aria-label="Add exam"><Plus size={15}/></button>
                </form>

                {subject.exams.map(exam=>(
                  <div className="exam-row" key={exam.id}>
                    <span>{exam.title}</span>
                    <strong>{Math.ceil((new Date(`${exam.exam_date}T00:00:00`)-new Date(new Date().toDateString()))/86400000)} days · {prettyDate(exam.exam_date)}</strong>
                    <button className="icon-button" onClick={()=>removeExam(exam.id)} aria-label="Delete exam"><X size={13}/></button>
                  </div>
                ))}

                <div className="subsection-label attendance-label">ATTENDANCE · {subject.attendance_percent===null?'No records':`${subject.attendance_percent}% (${subject.attendance_present}/${subject.attendance_total})`}</div>
                <div className="attendance-actions">
                  <input type="date" value={attendanceDate} onChange={e=>setAttendanceDate(e.target.value)}/>
                  <button className="secondary-button" onClick={()=>attendance(subject.id,'Present')}>Present</button>
                  <button className="secondary-button" onClick={()=>attendance(subject.id,'Absent')}>Absent</button>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </section>
  )
}

function RemindersPage() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState({
    title: '',
    reminder_date: isoDate(new Date()),
    reminder_time: '',
    category: 'Assignment',
    notes: ''
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [permission, setPermission] = useState(
    'Notification' in window ? Notification.permission : 'unsupported'
  )

  const notified = useRef(new Set())

  async function load() {
    try {
      const d = await api('/reminders')
      setItems(d.reminders || [])
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => { load() }, [])

  async function enableNotifications() {
    if (!('Notification' in window)) {
      setError('Your browser does not support notifications.')
      return
    }

    const result = await Notification.requestPermission()
    setPermission(result)

    if (result === 'granted') {
      new Notification('OrganizeMe', {
        body: 'Notifications are enabled! Your reminders will now notify you.'
      })
    }
  }

  useEffect(() => {
    if (permission !== 'granted') return

    function checkReminders() {
      const now = new Date()

      items.forEach(item => {
        if (item.completed || !item.reminder_time) return

        const due = new Date(`${item.reminder_date}T${item.reminder_time}:00`)
        const difference = now.getTime() - due.getTime()

        if (difference >= 0 && difference < 60000 && !notified.current.has(item.id)) {
          notified.current.add(item.id)
          new Notification(`Reminder: ${item.title}`, {
            body: `${item.category} · ${item.notes || 'It is time!'}`,
            tag: `reminder-${item.id}`
          })
        }
      })
    }

    checkReminders()
    const interval = setInterval(checkReminders, 15000)
    return () => clearInterval(interval)
  }, [items, permission])

  async function add(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/reminders', {method:'POST',body:JSON.stringify(form)})
      setForm({...form,title:'',notes:''})
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(item) {
    try {
      await api(`/reminders/${item.id}`,{method:'PATCH',body:JSON.stringify({completed:!item.completed})})
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function remove(id) {
    try {
      await api(`/reminders/${id}`,{method:'DELETE'})
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  const pending = items.filter(x => !x.completed)
  const done = items.filter(x => x.completed)

  return (
    <section className="feature-page">
      <PageHeader eyebrow="A LITTLE NUDGE AT THE RIGHT TIME" title="Reminders" subtitle="Keep assignments, practicals, journals and important dates in view."/>
      {error && <div className="notice-error">{error}</div>}

      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">NOTIFICATION SETTINGS</p><h3>Reminder alerts</h3></div><Bell size={20} className="soft-icon"/></div>
        {permission === 'granted' ? (
          <p>Notifications are enabled. You'll receive alerts when reminders are due.</p>
        ) : permission === 'unsupported' ? (
          <p>Your browser does not support notifications.</p>
        ) : permission === 'denied' ? (
          <p>Notifications are blocked. Allow them in your browser site settings.</p>
        ) : (
          <button className="primary-button" type="button" onClick={enableNotifications}><Bell size={16}/> Enable notifications</button>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">DON'T LET IT SLIP YOUR MIND</p><h3>Create a reminder</h3></div><Bell size={20} className="soft-icon"/></div>
        <form className="feature-form" onSubmit={add}>
          <input placeholder="What should you remember?" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/>
          <div className="feature-form-row">
            <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>
              <option>Assignment</option><option>Practical</option><option>Journal</option><option>Exam</option><option>College</option><option>Personal</option><option>Other</option>
            </select>
            <input type="date" value={form.reminder_date} onChange={e=>setForm({...form,reminder_date:e.target.value})} required/>
            <input type="time" value={form.reminder_time} onChange={e=>setForm({...form,reminder_time:e.target.value})}/>
          </div>
          <input placeholder="Notes (optional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
          <button className="primary-button" disabled={busy}><Plus size={16}/>{busy?'Saving…':'Save reminder'}</button>
        </form>
      </section>

      <section className="panel reminder-panel">
        <div className="panel-heading"><div><p className="eyebrow">YOUR TO-DO NUDGES</p><h3>Upcoming & pending</h3></div><span className="count-pill">{pending.length} pending</span></div>

        {pending.length===0 ? (
          <div className="empty-state"><div className="empty-icon">♡</div><strong>Nothing waiting on you.</strong><span>Add a reminder whenever you need one.</span></div>
        ) : pending.map(item=>(
          <article className="reminder-row" key={item.id}>
            <button className="check-button" onClick={()=>toggle(item)}><Circle size={20}/></button>
            <div className="reminder-copy"><strong>{item.title}</strong><small>{item.category} · {prettyDate(item.reminder_date)}{item.reminder_time?` · ${item.reminder_time}`:''}{item.notes?` · ${item.notes}`:''}</small></div>
            <button className="icon-button" onClick={()=>remove(item.id)}><Trash2 size={15}/></button>
          </article>
        ))}

        {done.length>0&&(
          <>
            <div className="subsection-label">COMPLETED</div>
            {done.map(item=>(
              <article className="reminder-row completed-reminder" key={item.id}>
                <button className="check-button" onClick={()=>toggle(item)}><CheckCircle2 size={20}/></button>
                <div className="reminder-copy"><strong>{item.title}</strong><small>{item.category} · {prettyDate(item.reminder_date)}</small></div>
                <button className="icon-button" onClick={()=>remove(item.id)}><Trash2 size={15}/></button>
              </article>
            ))}
          </>
        )}
      </section>
    </section>
  )
}

function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await api(`/auth/${mode}`,{method:'POST',body:JSON.stringify({email,password})})
      onLogin(data.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark large">O</div>
        <p className="eyebrow">YOUR PERSONAL ORGANIZER</p>
        <h1>Make room for<br/><em>what matters.</em></h1>
        <p className="muted auth-copy">Your schedule, tasks and reminders — thoughtfully organized in one place.</p>
        <div className="auth-tabs">
          <button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setError('')}}>Log in</button>
          <button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setError('')}}>Create account</button>
        </div>
        <form onSubmit={submit} className="auth-form">
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label>
          <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" minLength="8" required/></label>
          {error&&<p className="error">{error}</p>}
          <button className="primary-button full" disabled={busy}>{busy?'Please wait…':mode==='login'?'Log in to OrganizeMe':'Create my account'}</button>
        </form>
        <p className="tiny muted">Your account is private. Tasks are saved to your own account.</p>
      </section>
    </main>
  )
}

function App() {
  const [user, setUser] = useState(undefined)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('College')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState('Medium')
  const [adding, setAdding] = useState(false)

  const [page, setPage] = useState('dashboard')
  const [diaryStatus, setDiaryStatus] = useState(null)
  const [diaryLoading, setDiaryLoading] = useState(false)
  const [diaryError, setDiaryError] = useState('')
  const [pin, setPin] = useState('')
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [changingPin, setChangingPin] = useState(false)
  const [diaryEntries, setDiaryEntries] = useState([])
  const [searchText, setSearchText] = useState('')
  const [entryTitle, setEntryTitle] = useState('')
  const [entryContent, setEntryContent] = useState('')
  const [editingEntry, setEditingEntry] = useState(null)
  const [savingEntry, setSavingEntry] = useState(false)

  useEffect(() => {
    api('/auth/me')
      .then(data => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (user) {
      loadTasks()
      loadDiaryStatus()
    }
  }, [user])

  async function loadTasks() {
    try {
      const data = await api('/tasks')
      setTasks(data.tasks)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function addTask(event) {
    event.preventDefault()
    if (!title.trim()) return
    setAdding(true)
    try {
      const data = await api('/tasks',{method:'POST',body:JSON.stringify({title,category,due_date:dueDate,priority})})
      setTasks(current => [data.task,...current])
      setTitle('')
      setDueDate('')
      setPriority('Medium')
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setAdding(false)
    }
  }

  async function toggleTask(task) {
    try {
      await api(`/tasks/${task.id}`,{method:'PATCH',body:JSON.stringify({completed:!task.completed})})
      setTasks(current => current.map(item => item.id===task.id ? {...item,completed:!item.completed} : item))
    } catch (err) {
      setError(err.message)
    }
  }

  async function deleteTask(id) {
    try {
      await api(`/tasks/${id}`,{method:'DELETE'})
      setTasks(current => current.filter(task => task.id!==id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function logout() {
    await api('/auth/logout',{method:'POST'}).catch(()=>{})
    setUser(null)
    setTasks([])
    setDiaryEntries([])
    setDiaryStatus(null)
    setPage('dashboard')
  }

  async function loadDiaryStatus() {
    try {
      const data = await api('/diary/status')
      const hasPin = data.pin_setup ?? false
      setDiaryStatus({hasPin:Boolean(hasPin),unlocked:Boolean(data.unlocked)})
    } catch (err) {
      setDiaryError(err.message)
    }
  }

  async function openDiary() {
    setPage('diary')
    setDiaryError('')
    setDiaryLoading(true)
    try {
      const data = await api('/diary/status')
      const hasPin = data.pin_setup ?? false
      const status = {hasPin:Boolean(hasPin),unlocked:Boolean(data.unlocked)}
      setDiaryStatus(status)
      if(status.unlocked) await loadDiaryEntries()
      else setDiaryEntries([])
    } catch (err) {
      setDiaryError(err.message)
    } finally {
      setDiaryLoading(false)
    }
  }

  async function loadDiaryEntries(search = searchText) {
    try {
      const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''
      const data = await api(`/diary/entries${query}`)
      setDiaryEntries(data.entries||[])
      setDiaryError('')
    } catch (err) {
      setDiaryError(err.message)
    }
  }

  async function setupDiaryPin(event) {
    event.preventDefault()
    setDiaryError('')
    if(!/^\d{4}$/.test(pin)) {
      setDiaryError('Your PIN must contain exactly 4 digits.')
      return
    }
    setDiaryLoading(true)
    try {
      await api('/diary/pin',{method:'POST',body:JSON.stringify({pin})})
      setDiaryStatus({hasPin:true,unlocked:true})
      setPin('')
      await loadDiaryEntries('')
    } catch (err) {
      setDiaryError(err.message)
    } finally {
      setDiaryLoading(false)
    }
  }

  async function unlockDiary(event) {
    event.preventDefault()
    setDiaryError('')
    if(!/^\d{4}$/.test(pin)) {
      setDiaryError('Please enter your 4-digit PIN.')
      return
    }
    setDiaryLoading(true)
    try {
      await api('/diary/unlock',{method:'POST',body:JSON.stringify({pin})})
      setDiaryStatus({hasPin:true,unlocked:true})
      setPin('')
      await loadDiaryEntries('')
    } catch (err) {
      setDiaryError(err.message)
    } finally {
      setDiaryLoading(false)
    }
  }

  async function lockDiary() {
    try {
      await api('/diary/lock',{method:'POST'})
      setDiaryStatus(current => ({...current,unlocked:false}))
      setDiaryEntries([])
      setSearchText('')
      resetEntryForm()
      setChangingPin(false)
    } catch (err) {
      setDiaryError(err.message)
    }
  }

  async function updateDiaryPin(event) {
    event.preventDefault()
    setDiaryError('')
    if(!/^\d{4}$/.test(newPin)) {
      setDiaryError('Your new PIN must contain exactly 4 digits.')
      return
    }
    if(newPin!==confirmPin) {
      setDiaryError('The new PINs do not match.')
      return
    }
    setDiaryLoading(true)
    try {
      await api('/diary/pin',{method:'PUT',body:JSON.stringify({current_pin:currentPin,new_pin:newPin})})
      setCurrentPin('')
      setNewPin('')
      setConfirmPin('')
      setChangingPin(false)
      setDiaryError('')
    } catch (err) {
      setDiaryError(err.message)
    } finally {
      setDiaryLoading(false)
    }
  }

  function resetEntryForm() {
    setEntryTitle('')
    setEntryContent('')
    setEditingEntry(null)
  }

  function startEditing(entry) {
    setEditingEntry(entry.id)
    setEntryTitle(entry.title||'')
    setEntryContent(entry.content||'')
    window.scrollTo({top:0,behavior:'smooth'})
  }

  async function saveDiaryEntry(event) {
    event.preventDefault()
    if(!entryContent.trim()) {
      setDiaryError('Write something in your entry before saving.')
      return
    }
    setSavingEntry(true)
    setDiaryError('')
    try {
      const body = JSON.stringify({title:entryTitle.trim()||'Untitled entry',content:entryContent})
      if(editingEntry) {
        await api(`/diary/entries/${editingEntry}`,{method:'PATCH',body})
      } else {
        await api('/diary/entries',{method:'POST',body})
      }
      resetEntryForm()
      await loadDiaryEntries('')
      setSearchText('')
    } catch (err) {
      setDiaryError(err.message)
    } finally {
      setSavingEntry(false)
    }
  }

  async function deleteDiaryEntry(id) {
    if(!window.confirm('Are you sure you want to delete this diary entry?')) return
    try {
      await api(`/diary/entries/${id}`,{method:'DELETE'})
      setDiaryEntries(current => current.filter(entry => entry.id!==id))
      if(editingEntry===id) resetEntryForm()
    } catch (err) {
      setDiaryError(err.message)
    }
  }

  async function searchDiary(event) {
    event.preventDefault()
    await loadDiaryEntries(searchText)
  }

  const today = new Date()
  const dateLabel = new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long'}).format(today)
  const pending = tasks.filter(task => !task.completed)
  const completed = tasks.filter(task => task.completed)
  const dueSoon = pending.filter(task => task.due_date && task.due_date <= new Date(Date.now()+7*86400000).toISOString().slice(0,10))
  const progress = tasks.length ? Math.round((completed.length/tasks.length)*100) : 0

  if(loading || user===undefined) return <div className="loading-screen">Getting your space ready…</div>
  if(!user) return <AuthScreen onLogin={setUser}/>

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand"><div className="brand-mark">O</div><span>OrganizeMe</span></div>

        <p className="nav-label">WORKSPACE</p>
        <button className={`nav-item ${page==='dashboard'?'selected':''}`} onClick={()=>setPage('dashboard')}><LayoutDashboard size={18}/> Dashboard</button>
        <button className={`nav-item ${page==='calendar'?'selected':''}`} onClick={()=>setPage('calendar')}><CalendarDays size={18}/> My Calendar</button>
        <button className={`nav-item ${page==='schedule'?'selected':''}`} onClick={()=>setPage('schedule')}><Clock3 size={18}/> My Schedule</button>
        <button className={`nav-item ${page==='tasks'?'selected':''}`} onClick={()=>setPage('tasks')}><ClipboardCheck size={18}/> My Tasks</button>
        <button className={`nav-item ${page==='academics'?'selected':''}`} onClick={()=>setPage('academics')}><GraduationCap size={18}/> Academics</button>
        <button className={`nav-item ${page==='reminders'?'selected':''}`} onClick={()=>setPage('reminders')}><Bell size={18}/> Reminders</button>

        <p className="nav-label diary-nav-label">PERSONAL</p>
        <button className={`nav-item ${page==='diary'?'selected':''}`} onClick={openDiary}>
          <BookHeart size={18}/> My Little Diary <Heart size={13} className="diary-heart"/>
        </button>
        <button className={`nav-item ${page==='ai'?'selected':''}`} onClick={()=>setPage('ai')}>
          <Sparkles size={18}/><span>AI Assistant</span>
        </button>

        <div className="sidebar-bottom">
          <div className="user-chip">
            <div className="avatar">{user.email[0].toUpperCase()}</div>
            <div className="user-details"><strong>{user.email.split('@')[0]}</strong><small>{user.email}</small></div>
          </div>
          <button className="logout-button" onClick={logout}><LogOut size={16}/> Log out</button>
        </div>
      </aside>

      <main className="main-content">
        {page==='dashboard' ? (
          <>
            <header className="topbar">
              <div><span className="eyebrow">YOUR SPACE, YOUR PACE</span><h2>Dashboard</h2></div>
              <div className="date-pill"><CalendarDays size={16}/> {dateLabel}</div>
            </header>

            <section className="welcome-row">
              <div>
                <p className="eyebrow">A LITTLE MORE ORGANIZED</p>
                <h1>Hello, {user.email.split('@')[0]} <span>✿</span></h1>
                <p className="muted">Let's make today feel a little lighter.</p>
              </div>
              <div className="welcome-art"><Sparkles size={24}/><span>One thing<br/>at a time.</span></div>
            </section>

            {error&&<div className="notice-error"><span>{error}</span><button onClick={()=>setError('')}><X size={16}/></button></div>}

            <section className="stats-grid">
              <article className="stat-card blush"><div className="stat-icon"><CheckCircle2 size={19}/></div><span>Pending tasks</span><strong>{pending.length}</strong><small>Things still on your list</small></article>
              <article className="stat-card cream"><div className="stat-icon"><Clock3 size={19}/></div><span>Due soon</span><strong>{dueSoon.length}</strong><small>Due within the next 7 days</small></article>
              <article className="stat-card sage"><div className="stat-icon"><Check size={19}/></div><span>Completed</span><strong>{completed.length}</strong><small>Little wins add up</small></article>
            </section>

            <div className="content-grid">
              <section className="panel task-panel">
                <div className="panel-heading"><div><p className="eyebrow">STAY ON TOP OF IT</p><h3>My tasks</h3></div><span className="count-pill">{pending.length} pending</span></div>

                <form className="add-task-form" onSubmit={addTask}>
                  <input className="task-title-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="What do you need to remember?" aria-label="Task title" required/>
                  <div className="form-row">
                    <select value={category} onChange={e=>setCategory(e.target.value)} aria-label="Category"><option>College</option><option>Personal</option><option>Work</option><option>Other</option></select>
                    <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} aria-label="Due date"/>
                    <select value={priority} onChange={e=>setPriority(e.target.value)} aria-label="Priority"><option>Low</option><option>Medium</option><option>High</option></select>
                    <button className="primary-button add-button" disabled={adding}><Plus size={17}/> {adding?'Adding…':'Add task'}</button>
                  </div>
                </form>

                <div className="task-list">
                  {tasks.length===0 ? (
                    <div className="empty-state"><div className="empty-icon">✿</div><strong>Your list is fresh and clear.</strong><span>Add your first task above. You've got this.</span></div>
                  ) : tasks.map(task=>(
                    <article className={`task-item ${task.completed?'is-complete':''}`} key={task.id}>
                      <button className="check-button" onClick={()=>toggleTask(task)} aria-label={task.completed?'Mark as pending':'Mark as complete'}>
                        {task.completed?<CheckCircle2 size={21}/>:<Circle size={21}/>}
                      </button>
                      <div className="task-info">
                        <strong>{task.title}</strong>
                        <div className="task-meta">
                          <span>{task.category}</span>
                          {task.due_date&&<span><CalendarDays size={12}/>{new Date(`${task.due_date}T00:00:00`).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</span>}
                          <span className={`priority ${task.priority.toLowerCase()}`}>{task.priority}</span>
                        </div>
                      </div>
                      <button className="icon-button delete-button" onClick={()=>deleteTask(task.id)} aria-label="Delete task"><Trash2 size={16}/></button>
                    </article>
                  ))}
                </div>
              </section>

              <aside className="right-column">
                <section className="panel progress-panel">
                  <p className="eyebrow">YOUR MOMENTUM</p><h3>Small steps count.</h3>
                  <div className="progress-ring" style={{'--progress':`${progress}%`}}><div><strong>{progress}%</strong><small>complete</small></div></div>
                  <p className="muted center">{completed.length} of {tasks.length} tasks completed</p>
                </section>
                <section className="quote-card"><span>“</span><p>You don't have to do it all. Just the next thing.</p><small>A gentle reminder from OrganizeMe</small></section>
                <section className="panel coming-panel">
                  <div className="coming-title"><Sparkles size={17}/><strong>Your little world, organized ♡</strong></div>
                  <p>Everything you need to stay on top of college life, manage your daily plans and make time for yourself.</p>
                  <div className="coming-features"><span>✿ Timetable</span><span>♡ Academics</span><span>✿ Attendance</span><span>♡ Reminders</span><span>✿ AI Assistant</span></div>
                </section>
              </aside>
            </div>

            <footer>Made for a calmer, more organized you <span>♡</span></footer>
          </>
        ) : page==='calendar' ? (
          <CalendarPage/>
        ) : page==='schedule' ? (
          <SchedulePage/>
        ) : page==='academics' ? (
          <AcademicsPage/>
        ) : page==='reminders' ? (
          <RemindersPage/>
        ) : page==='ai' ? (
          <AIAssistant/>
        ) : page==='tasks' ? (
          <section className="feature-page">
            <PageHeader eyebrow="YOUR LITTLE TO-DO SPACE" title="My Tasks" subtitle="One thing at a time. You've got this."/>
            {error&&<div className="notice-error"><span>{error}</span><button onClick={()=>setError('')}><X size={16}/></button></div>}
            <section className="panel task-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">STAY ON TOP OF IT</p><h3>My tasks</h3></div>
                <span className="count-pill">{pending.length} pending</span>
              </div>
              <form className="add-task-form" onSubmit={addTask}>
                <input className="task-title-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="What do you need to remember?" aria-label="Task title" required/>
                <div className="form-row">
                  <select value={category} onChange={e=>setCategory(e.target.value)} aria-label="Category"><option>College</option><option>Personal</option><option>Work</option><option>Other</option></select>
                  <input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)} aria-label="Due date"/>
                  <select value={priority} onChange={e=>setPriority(e.target.value)} aria-label="Priority"><option>Low</option><option>Medium</option><option>High</option></select>
                  <button className="primary-button add-button" disabled={adding}><Plus size={17}/>{adding?'Adding…':'Add task'}</button>
                </div>
              </form>
              <div className="task-list">
                {tasks.length===0 ? (
                  <div className="empty-state"><div className="empty-icon">✿</div><strong>Your list is fresh and clear.</strong><span>Add your first task above.</span></div>
                ) : tasks.map(task=>(
                  <article className={`task-item ${task.completed?'is-complete':''}`} key={task.id}>
                    <button className="check-button" onClick={()=>toggleTask(task)} aria-label={task.completed?'Mark as pending':'Mark as complete'}>
                      {task.completed?<CheckCircle2 size={21}/>:<Circle size={21}/>}
                    </button>
                    <div className="task-info">
                      <strong>{task.title}</strong>
                      <div className="task-meta">
                        <span>{task.category}</span>
                        {task.due_date&&<span><CalendarDays size={12}/>{prettyDate(task.due_date)}</span>}
                        <span className={`priority ${task.priority.toLowerCase()}`}>{task.priority}</span>
                      </div>
                    </div>
                    <button className="icon-button delete-button" onClick={()=>deleteTask(task.id)} aria-label="Delete task"><Trash2 size={16}/></button>
                  </article>
                ))}
              </div>
            </section>
          </section>
        ) : page==='more' ? (
          <section className="feature-page more-page">
            <PageHeader eyebrow="YOUR LITTLE WORLD" title="More" subtitle="Everything else, all in one place."/>
            <div className="more-menu">
              <button onClick={()=>setPage('academics')}>
                <GraduationCap/>
                <span><strong>Academics</strong><small>Subjects, syllabus and attendance</small></span>
                <ChevronRight/>
              </button>
              <button onClick={()=>setPage('reminders')}>
                <Bell/>
                <span><strong>Reminders</strong><small>Never forget an important thing</small></span>
                <ChevronRight/>
              </button>
              <button onClick={openDiary}>
                <BookHeart/>
                <span><strong>My Little Diary</strong><small>Your private corner</small></span>
                <ChevronRight/>
              </button>
              <button onClick={()=>setPage('ai')}>
                <Sparkles/>
                <span><strong>AI Assistant</strong><small>Your personal AI helper</small></span>
                <ChevronRight/>
              </button>
              <button onClick={logout}>
                <LogOut/>
                <span><strong>Log out</strong><small>Sign out of your account</small></span>
                <ChevronRight/>
              </button>
            </div>
          </section>
        ) : (
          <section className="diary-page">
            <header className="topbar diary-topbar">
              <div><span className="eyebrow">A LITTLE SPACE THAT'S JUST YOURS</span><h2><BookHeart size={25}/> My Little Diary</h2></div>
              <button className="secondary-button" onClick={()=>setPage('dashboard')}><ArrowLeft size={16}/> Dashboard</button>
            </header>

            <div className="diary-intro">
              <div><p className="eyebrow">YOUR THOUGHTS, YOUR SPACE</p><h1>A page for <em>everything.</em> <span>♡</span></h1><p className="muted">Write the things you want to remember, the things you need to let out, or simply anything on your mind.</p></div>
              <div className="diary-decoration">🎀</div>
            </div>

            {diaryError&&<div className="notice-error"><span>{diaryError}</span><button onClick={()=>setDiaryError('')}><X size={16}/></button></div>}

            {diaryLoading&&!diaryStatus ? (
              <div className="diary-lock-card">Preparing your diary…</div>
            ) : diaryStatus&&!diaryStatus.hasPin ? (
              <div className="diary-lock-card">
                <div className="diary-lock-icon"><LockKeyhole size={27}/></div>
                <p className="eyebrow">JUST BETWEEN YOU AND YOU</p><h3>Create your diary PIN</h3>
                <p className="muted">Choose a 4-digit PIN. You'll need it whenever you open your diary.</p>
                <form className="diary-pin-form" onSubmit={setupDiaryPin}>
                  <input type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength="4" placeholder="••••" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,4))} aria-label="Create 4-digit PIN" required/>
                  <button className="primary-button full" disabled={diaryLoading}>Create my PIN</button>
                </form>
              </div>
            ) : diaryStatus&&!diaryStatus.unlocked ? (
              <div className="diary-lock-card">
                <div className="diary-lock-icon"><LockKeyhole size={27}/></div>
                <p className="eyebrow">YOUR PRIVATE CORNER</p><h3>Your diary is locked</h3>
                <p className="muted">Enter your 4-digit PIN to open your little space.</p>
                <form className="diary-pin-form" onSubmit={unlockDiary}>
                  <input type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength="4" placeholder="••••" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,4))} aria-label="Enter 4-digit PIN" required/>
                  <button className="primary-button full" disabled={diaryLoading}>Unlock my diary</button>
                </form>
              </div>
            ) : diaryStatus?.unlocked ? (
              <>
                <div className="diary-toolbar">
                  <div className="diary-private-note"><LockKeyhole size={15}/> Your diary is unlocked and private</div>
                  <div className="diary-toolbar-actions">
                    <button className="secondary-button" onClick={()=>{setChangingPin(!changingPin);setDiaryError('')}}><LockKeyhole size={15}/> Change PIN</button>
                    <button className="secondary-button" onClick={lockDiary}><LockKeyhole size={15}/> Lock diary</button>
                  </div>
                </div>

                {changingPin&&(
                  <form className="panel change-pin-panel" onSubmit={updateDiaryPin}>
                    <h3>Change your diary PIN</h3>
                    <div className="change-pin-fields">
                      <input type="password" inputMode="numeric" maxLength="4" placeholder="Current PIN" value={currentPin} onChange={e=>setCurrentPin(e.target.value.replace(/\D/g,'').slice(0,4))} required/>
                      <input type="password" inputMode="numeric" maxLength="4" placeholder="New 4-digit PIN" value={newPin} onChange={e=>setNewPin(e.target.value.replace(/\D/g,'').slice(0,4))} required/>
                      <input type="password" inputMode="numeric" maxLength="4" placeholder="Confirm new PIN" value={confirmPin} onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,'').slice(0,4))} required/>
                    </div>
                    <div className="diary-form-actions">
                      <button className="primary-button" disabled={diaryLoading}>Save new PIN</button>
                      <button type="button" className="secondary-button" onClick={()=>setChangingPin(false)}>Cancel</button>
                    </div>
                  </form>
                )}

                <div className="diary-layout">
                  <section className="panel diary-editor">
                    <div className="panel-heading">
                      <div><p className="eyebrow">{editingEntry?'MAKE A LITTLE CHANGE':'A FRESH PAGE'}</p><h3>{editingEntry?'Edit your entry':'Write something'}</h3></div>
                      <span className="diary-editor-heart">♡</span>
                    </div>
                    <form onSubmit={saveDiaryEntry}>
                      <input className="diary-title-input" value={entryTitle} onChange={e=>setEntryTitle(e.target.value)} placeholder="Give this page a title…" maxLength="120"/>
                      <textarea className="diary-content-input" value={entryContent} onChange={e=>setEntryContent(e.target.value)} placeholder={"Dear diary...\n\nWhat's on your mind today?"} rows="10" maxLength="20000" required/>
                      <div className="diary-editor-footer">
                        <span>{entryContent.length}/20,000 characters</span>
                        <div className="diary-form-actions">
                          {editingEntry&&<button type="button" className="secondary-button" onClick={resetEntryForm}>Cancel</button>}
                          <button className="primary-button" disabled={savingEntry}><Save size={16}/>{savingEntry?'Saving…':editingEntry?'Update entry':'Save entry'}</button>
                        </div>
                      </div>
                    </form>
                  </section>

                  <section className="panel diary-entries-panel">
                    <div className="panel-heading"><div><p className="eyebrow">LITTLE PIECES OF YOU</p><h3>Your pages</h3></div><span className="count-pill">{diaryEntries.length} entries</span></div>
                    <form className="diary-search" onSubmit={searchDiary}>
                      <Search size={17}/>
                      <input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Search your diary…" aria-label="Search diary entries"/>
                      <button type="submit">Search</button>
                    </form>
                    <div className="diary-entry-list">
                      {diaryEntries.length===0 ? (
                        <div className="empty-state"><div className="empty-icon">♡</div><strong>No pages here just yet.</strong><span>Your first entry can start with anything.</span></div>
                      ) : diaryEntries.map(entry=>(
                        <article className="diary-entry-card" key={entry.id}>
                          <div className="diary-entry-top">
                            <div>
                              <h4>{entry.title||'Untitled entry'}</h4>
                              <small>{new Date(entry.updated_at||entry.created_at).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})}</small>
                            </div>
                            <div className="diary-entry-actions">
                              <button className="icon-button" onClick={()=>startEditing(entry)} aria-label="Edit entry"><Pencil size={15}/></button>
                              <button className="icon-button delete-button" onClick={()=>deleteDiaryEntry(entry.id)} aria-label="Delete entry"><Trash2 size={15}/></button>
                            </div>
                          </div>
                          <p>{entry.content}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              </>
            ) : (
              <div className="diary-lock-card">Your diary is getting ready…</div>
            )}

            <footer>A little corner for your thoughts <span>♡</span></footer>
          </section>
        )}
      </main>

      <nav className="mobile-bottom-nav">
        <button className={page==='dashboard'?'active':''} onClick={()=>setPage('dashboard')}>
          <LayoutDashboard/><span>Home</span>
        </button>
        <button className={page==='calendar'?'active':''} onClick={()=>setPage('calendar')}>
          <CalendarDays/><span>Calendar</span>
        </button>
        <button className={page==='schedule'?'active':''} onClick={()=>setPage('schedule')}>
          <Clock3/><span>Schedule</span>
        </button>
        <button className={page==='tasks'?'active':''} onClick={()=>setPage('tasks')}>
          <ClipboardCheck/><span>Tasks</span>
        </button>
        <button className={['more','academics','reminders','diary','ai'].includes(page)?'active':''} onClick={()=>setPage('more')}>
          <Heart/><span>More</span>
        </button>
      </nav>
    </div>
  )
}

export default App
