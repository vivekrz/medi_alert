import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, CalendarDays, Check, ChevronRight, Clock3, HeartPulse, History,
  LayoutDashboard, LogOut, Menu, Pill, Plus, Settings, ShieldCheck,
  UserRound, Users, X
} from 'lucide-react'
import './App.css'

const API = '/api'
async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  })
  if (response.status === 204) return null
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || 'Request failed')
  return data
}

function Logo() {
  return <Link className="logo" to="/"><span className="logo-mark"><HeartPulse size={23} /></span><span>MediCare</span></Link>
}

function Landing() {
  return (
    <main className="landing">
      <nav className="landing-nav">
        <Logo />
        <div className="nav-actions"><Link className="text-link" to="/login">Log in</Link><Link className="primary-btn" to="/register">Get started</Link></div>
      </nav>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow">Your health, thoughtfully managed</span>
          <h1>Never miss a dose.<br /><em>Stay connected.</em></h1>
          <p>MediCare helps patients follow their medication plans while keeping family and caregivers informed.</p>
          <div className="hero-actions"><Link className="primary-btn large" to="/register">Create free account <ChevronRight size={18} /></Link><Link className="secondary-btn large" to="/login">Sign in</Link></div>
          <div className="trust-row"><ShieldCheck size={17} /> Private & secure <span /> <Check size={17} /> Easy to use</div>
        </div>
        <div className="hero-card">
          <div className="phone-card">
            <div className="phone-head"><div><small>Good morning</small><strong>Margaret</strong></div><div className="avatar">MW</div></div>
            <div className="progress-ring"><strong>75%</strong><small>today</small></div>
            <div className="dose-preview"><div className="pill-icon"><Pill size={19} /></div><div><strong>Metformin</strong><small>500 mg · with food</small></div><b>8:00 AM</b></div>
            <button className="taken-preview"><Check size={18} /> Mark as taken</button>
          </div>
        </div>
      </section>
      <section className="features">
        <article><span><Bell /></span><h3>Timely reminders</h3><p>Clear reminders and dose tracking, wherever you are.</p></article>
        <article><span><Users /></span><h3>Caregiver connection</h3><p>Authorized family members stay informed in real time.</p></article>
        <article><span><History /></span><h3>Clear records</h3><p>Review adherence, missed doses, and medication history.</p></article>
      </section>
    </main>
  )
}

function AuthPage({ mode, setUser }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'PATIENT' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (mode === 'register' && form.password !== form.confirm) return setError('Passwords do not match')
    setLoading(true)
    try {
      const data = mode === 'register'
        ? await api('/auth/register', { method: 'POST', body: JSON.stringify(form) })
        : await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: form.email, password: form.password }) })
      setUser(data.user)
      navigate(data.user.role === 'PATIENT' ? '/dashboard' : '/caregiver')
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }
  return (
    <main className="auth-layout">
      <Link className="auth-brand" to="/"><Logo /></Link>
      <form className="auth-card" onSubmit={submit}>
        <span className="eyebrow">{mode === 'register' ? 'Create your account' : 'Welcome back'}</span>
        <h2>{mode === 'register' ? 'Start caring with confidence' : 'Log in to MediCare'}</h2>
        {error && <div className="alert error">{error}</div>}
        {mode === 'register' && <label>Full name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Alex Morgan" /></label>}
        <label>Email address<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
        <label>Password<input type="password" required minLength={mode === 'register' ? 8 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></label>
        {mode === 'register' && <>
          <label>Confirm password<input type="password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></label>
          <label>Account type<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="PATIENT">Patient</option><option value="CAREGIVER">Caregiver</option></select></label>
        </>}
        {mode === 'login' && <Link className="forgot" to="/forgot">Forgot password?</Link>}
        <button className="primary-btn auth-submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Log in'}</button>
        <p className="auth-switch">{mode === 'register' ? 'Already have an account?' : 'New to MediCare?'} <Link to={mode === 'register' ? '/login' : '/register'}>{mode === 'register' ? 'Log in' : 'Create account'}</Link></p>
      </form>
    </main>
  )
}

function Shell({ user, setUser, children }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const logout = async () => {
    await api('/auth/logout', { method: 'POST', body: '{}' })
    setUser(null)
    navigate('/')
  }
  const links = user.role === 'PATIENT'
    ? [[ '/dashboard', LayoutDashboard, 'Dashboard'], ['/medicines', Pill, 'Medicines'], ['/calendar', CalendarDays, 'Calendar'], ['/history', History, 'History'], ['/notifications', Bell, 'Notifications']]
    : [['/caregiver', LayoutDashboard, 'Dashboard'], ['/notifications', Bell, 'Notifications'], ['/profile', Settings, 'Settings']]
  return (
    <div className="app-shell">
      <aside className={open ? 'sidebar open' : 'sidebar'}>
        <div className="side-head"><Logo /><button className="icon-btn close" onClick={() => setOpen(false)}><X /></button></div>
        <nav>{links.map(([path, Icon, label]) => <Link key={path} className={location.pathname === path ? 'side-link active' : 'side-link'} to={path} onClick={() => setOpen(false)}><Icon size={20} /><span>{label}</span></Link>)}</nav>
        <button className="side-link profile-link" onClick={() => navigate('/profile')}><UserRound size={20} /><span>{user.name}</span></button>
        <button className="side-link logout" onClick={logout}><LogOut size={20} /><span>Log out</span></button>
      </aside>
      {open && <button className="backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className="workspace">
        <header className="topbar"><button className="icon-btn menu" onClick={() => setOpen(true)}><Menu /></button><div /><button className="icon-btn" onClick={() => navigate('/notifications')}><Bell /></button><div className="avatar">{user.name.split(' ').map(x => x[0]).join('').slice(0,2)}</div></header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}

function PatientDashboard() {
  const [doses, setDoses] = useState([])
  const [error, setError] = useState('')
  const load = async () => { try { setDoses((await api('/doses/today')).doses) } catch (err) { setError(err.message) } }
  useEffect(() => { load() }, [])
  const confirm = async (id) => { await api(`/doses/${id}/confirm`, { method: 'POST', body: '{}' }); load() }
  const skip = async (id) => { const reason = window.prompt('Optional reason for skipping') || ''; await api(`/doses/${id}/skip`, { method: 'POST', body: JSON.stringify({ reason }) }); load() }
  const taken = doses.filter(d => d.status === 'TAKEN').length
  const missed = doses.filter(d => d.status === 'MISSED').length
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">TODAY'S OVERVIEW</span><h1>Your medication plan</h1></div><Link className="primary-btn" to="/medicines"><Plus size={18} /> Add medicine</Link></div>
      {error && <div className="alert error">{error}</div>}
      <div className="stats-grid">
        <article className="stat-card blue"><span><Pill /></span><div><small>Today's doses</small><strong>{doses.length}</strong></div></article>
        <article className="stat-card green"><span><Check /></span><div><small>Confirmed</small><strong>{taken}</strong></div></article>
        <article className="stat-card coral"><span><Bell /></span><div><small>Missed</small><strong>{missed}</strong></div></article>
      </div>
      <section className="panel"><div className="panel-head"><div><h2>Today's schedule</h2><p>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div></div>
        {doses.length === 0 ? <div className="empty"><Pill /><h3>No doses scheduled today</h3><p>Add a medicine and schedule to get started.</p></div> : <div className="dose-list">{doses.map(dose => (
          <article className="dose-row" key={dose.id}>
            <div className="dose-time"><Clock3 size={17} /><strong>{new Date(dose.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong></div>
            <div className="dose-info"><div className="pill-icon"><Pill size={18} /></div><div><strong>{dose.schedule.medicine.name}</strong><small>{dose.schedule.medicine.dosageAmount} {dose.schedule.medicine.dosageUnit} · {dose.schedule.medicine.instructions || 'Follow prescribed instructions'}</small></div></div>
            <span className={`status ${dose.status.toLowerCase()}`}>{dose.status}</span>
            {(dose.status === 'UPCOMING' || dose.status === 'DUE') && <div className="dose-actions"><button className="taken-btn" onClick={() => confirm(dose.id)}><Check size={17} /> Taken</button><button className="skip-btn" onClick={() => skip(dose.id)}>Skip</button></div>}
          </article>
        ))}</div>}
      </section>
    </>
  )
}

function Medicines() {
  const [medicines, setMedicines] = useState([])
  const [search, setSearch] = useState('')
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ name: '', dosageAmount: '', dosageUnit: 'mg', instructions: '', prescribingDoctor: '', startDate: new Date().toISOString().slice(0, 10) })
  const [error, setError] = useState('')
  const load = async () => { try { setMedicines((await api(`/medicines?search=${encodeURIComponent(search)}`)).medicines) } catch (err) { setError(err.message) } }
  useEffect(() => { load() }, [search])
  const submit = async (event) => {
    event.preventDefault()
    try {
      await api('/medicines', { method: 'POST', body: JSON.stringify({ ...form, startDate: new Date(form.startDate).toISOString() }) })
      setShow(false); setForm({ name: '', dosageAmount: '', dosageUnit: 'mg', instructions: '', prescribingDoctor: '', startDate: new Date().toISOString().slice(0, 10) }); load()
    } catch (err) { setError(err.message) }
  }
  const archive = async (id) => { if (!window.confirm('Archive this medicine?')) return; await api(`/medicines/${id}`, { method: 'DELETE' }); load() }
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">MEDICATIONS</span><h1>Medicine records</h1></div><button className="primary-btn" onClick={() => setShow(true)}><Plus size={18} /> Add medicine</button></div>
      {error && <div className="alert error">{error}</div>}
      <section className="panel">
        <div className="panel-head"><input className="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search medicines…" /></div>
        {medicines.length === 0 ? <div className="empty"><Pill /><h3>No medicines found</h3><p>Add a medicine record to build today's schedule.</p></div> : <div className="medicine-grid">{medicines.map(medicine => (
          <article className="medicine-card" key={medicine.id}><div className="pill-icon"><Pill /></div><div className="medicine-main"><h3>{medicine.name}</h3><p>{medicine.dosageAmount} {medicine.dosageUnit}</p><small>{medicine.instructions || 'No special instructions'}</small></div><button className="icon-btn" title="Archive" onClick={() => archive(medicine.id)}><X size={18} /></button></article>
        ))}</div>}
      </section>
      {show && <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="modal-head"><h2>Add medicine</h2><button type="button" className="icon-btn" onClick={() => setShow(false)}><X /></button></div>
        <div className="form-grid"><label>Medicine name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Dosage amount<input required value={form.dosageAmount} onChange={e => setForm({ ...form, dosageAmount: e.target.value })} /></label><label>Unit<select value={form.dosageUnit} onChange={e => setForm({ ...form, dosageUnit: e.target.value })}><option>mg</option><option>mcg</option><option>mL</option><option>tablet</option><option>capsule</option></select></label><label>Start date<input type="date" required value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} /></label><label className="full">Instructions<textarea value={form.instructions} onChange={e => setForm({ ...form, instructions: e.target.value })} /></label><label className="full">Prescribing doctor<input value={form.prescribingDoctor} onChange={e => setForm({ ...form, prescribingDoctor: e.target.value })} /></label></div>
        <div className="modal-actions"><button type="button" className="secondary-btn" onClick={() => setShow(false)}>Cancel</button><button className="primary-btn">Save medicine</button></div>
      </form></div>}
    </>
  )
}

function HistoryPage({ calendar = false }) {
  const [doses, setDoses] = useState([])
  useEffect(() => { api(calendar ? '/doses/today' : '/doses/history').then(data => setDoses(data.doses)).catch(() => setDoses([])) }, [calendar])
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">{calendar ? 'SCHEDULE' : 'ACTIVITY'}</span><h1>{calendar ? 'Medication calendar' : 'Medication history'}</h1></div></div>
      <section className="panel"><div className="panel-head"><h2>{calendar ? 'Today' : 'Recent doses'}</h2></div>
        {doses.length === 0 ? <div className="empty"><CalendarDays /><h3>No dose records</h3></div> : <div className="history-list">{doses.map(dose => (
          <article key={dose.id} className="history-row"><div className="pill-icon"><Pill /></div><div><strong>{dose.schedule.medicine.name}</strong><small>{new Date(dose.scheduledAt).toLocaleString()}</small></div><span className={`status ${dose.status.toLowerCase()}`}>{dose.status}</span></article>
        ))}</div>}
      </section>
    </>
  )
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  useEffect(() => { api('/notifications').then(data => setNotifications(data.notifications)).catch(() => setNotifications([])) }, [])
  const read = async (id) => { await api(`/notifications/${id}/read`, { method: 'PUT', body: '{}' }); setNotifications(items => items.map(item => item.id === id ? { ...item, read: true } : item)) }
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">UPDATES</span><h1>Notifications</h1></div></div>
      <section className="panel">{notifications.length === 0 ? <div className="empty"><Bell /><h3>You’re all caught up</h3><p>No notifications right now.</p></div> : notifications.map(item => <article className={item.read ? 'notification read' : 'notification'} key={item.id}><span className="pill-icon"><Bell /></span><div><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>{!item.read && <button className="secondary-btn" onClick={() => read(item.id)}>Mark read</button>}</article>)}</section>
    </>
  )
}

function CaregiverDashboard() {
  const [links, setLinks] = useState([])
  const [selected, setSelected] = useState(null)
  const [details, setDetails] = useState(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const load = async () => { try { setLinks((await api('/caregiver/patients')).links) } catch (err) { setError(err.message) } }
  useEffect(() => { load() }, [])
  useEffect(() => { if (selected) api(`/caregiver/patients/${selected}/dashboard`).then(setDetails).catch(err => setError(err.message)) }, [selected])
  const invite = async (event) => { event.preventDefault(); try { await api('/caregiver/invitations', { method: 'POST', body: JSON.stringify({ patientEmail: email }) }); setEmail(''); load() } catch (err) { setError(err.message) } }
  useEffect(() => { if (links[0]?.status === 'ACCEPTED') setSelected(links[0].patient.id) }, [links])
  const patients = links.filter(link => link.status === 'ACCEPTED')
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">CAREGIVER DASHBOARD</span><h1>Patient overview</h1></div><form className="invite-form" onSubmit={invite}><input type="email" required placeholder="Patient email" value={email} onChange={e => setEmail(e.target.value)} /><button className="primary-btn">Invite</button></form></div>
      {error && <div className="alert error">{error}</div>}
      {details ? <><div className="stats-grid"><article className="stat-card blue"><span><Users /></span><div><small>Connected patients</small><strong>{patients.length}</strong></div></article><article className="stat-card green"><span><Check /></span><div><small>Taken today</small><strong>{details.summary.taken}</strong></div></article><article className="stat-card coral"><span><Bell /></span><div><small>Missed today</small><strong>{details.summary.missed}</strong></div></article></div>
        <section className="panel"><div className="panel-head"><div><h2>{details.patient.name}'s schedule</h2><p>Today's medication activity</p></div></div>{details.doses.map(dose => <article className="history-row" key={dose.id}><div className="pill-icon"><Pill /></div><div><strong>{dose.schedule.medicine.name}</strong><small>{new Date(dose.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div><span className={`status ${dose.status.toLowerCase()}`}>{dose.status}</span></article>)}</section></> :
        <section className="panel"><div className="empty"><Users /><h3>No connected patients</h3><p>Enter a patient's email to send a caregiver invitation.</p></div></section>}
    </>
  )
}

function Profile({ user, setUser }) {
  const [name, setName] = useState(user.name)
  const [timezone, setTimezone] = useState(user.timezone || 'UTC')
  const [message, setMessage] = useState('')
  const save = async (event) => { event.preventDefault(); setMessage('Profile preferences are saved for this session.'); setUser({ ...user, name, timezone }) }
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">ACCOUNT</span><h1>Profile & settings</h1></div></div>
      <form className="panel settings-form" onSubmit={save}>{message && <div className="alert success">{message}</div>}<label>Full name<input value={name} onChange={e => setName(e.target.value)} /></label><label>Email<input value={user.email} disabled /></label><label>Timezone<select value={timezone} onChange={e => setTimezone(e.target.value)}><option>UTC</option><option>America/New_York</option><option>America/Chicago</option><option>Europe/London</option><option>Asia/Kolkata</option></select></label><button className="primary-btn">Save changes</button></form>
    </>
  )
}

function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const submit = async (event) => { event.preventDefault(); try { setMessage((await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })).message) } catch (err) { setMessage(err.message) } }
  return <main className="auth-layout"><Link className="auth-brand" to="/"><Logo /></Link><form className="auth-card" onSubmit={submit}><h2>Reset your password</h2>{message && <div className="alert success">{message}</div>}<label>Email address<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><button className="primary-btn auth-submit">Send reset instructions</button><Link className="forgot" to="/login">Back to login</Link></form></main>
}

function Protected({ user, setUser, children }) {
  return user ? <Shell user={user} setUser={setUser}>{children}</Shell> : <Navigate to="/login" replace />
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => { api('/auth/me').then(data => setUser(data.user)).catch(() => setUser(null)).finally(() => setLoading(false)) }, [])
  if (loading) return <div className="loading-screen"><span className="logo-mark"><HeartPulse /></span><p>Loading MediCare…</p></div>
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={user ? <Navigate to={user.role === 'PATIENT' ? '/dashboard' : '/caregiver'} /> : <Landing />} />
        <Route path="/login" element={user ? <Navigate to={user.role === 'PATIENT' ? '/dashboard' : '/caregiver'} /> : <AuthPage mode="login" setUser={setUser} />} />
        <Route path="/register" element={user ? <Navigate to={user.role === 'PATIENT' ? '/dashboard' : '/caregiver'} /> : <AuthPage mode="register" setUser={setUser} />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/dashboard" element={<Protected user={user} setUser={setUser}><PatientDashboard /></Protected>} />
        <Route path="/medicines" element={<Protected user={user} setUser={setUser}><Medicines /></Protected>} />
        <Route path="/calendar" element={<Protected user={user} setUser={setUser}><HistoryPage calendar /></Protected>} />
        <Route path="/history" element={<Protected user={user} setUser={setUser}><HistoryPage /></Protected>} />
        <Route path="/notifications" element={<Protected user={user} setUser={setUser}><NotificationsPage /></Protected>} />
        <Route path="/caregiver" element={<Protected user={user} setUser={setUser}><CaregiverDashboard /></Protected>} />
        <Route path="/profile" element={<Protected user={user} setUser={setUser}><Profile user={user} setUser={setUser} /></Protected>} />
      </Routes>
    </BrowserRouter>
  )
}
