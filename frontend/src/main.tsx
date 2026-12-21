import React from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

type Telemetry = { temperature_c?: number; humidity_pct?: number; motion?: boolean; power?: boolean; battery_pct?: number; level?: number; timestamp?: string }
type Device = { device_id: string; device_type?: string; room?: string; status?: string; latest?: Telemetry | null; state?: Record<string, unknown> | null; updated_at?: string }
const API = 'http://127.0.0.1:8000'
const title = (value = '') => value.replace(/_/g, ' ').replace(/\b\w/g, (letter: string) => letter.toUpperCase())

function App() {
  const [devices, setDevices] = React.useState<Device[]>([])
  const [connected, setConnected] = React.useState(false)
  const [error, setError] = React.useState('')
  const [room, setRoom] = React.useState('all')
  const [toast, setToast] = React.useState('')

  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/devices`)
      if (!response.ok) throw new Error('API unavailable')
      setDevices(await response.json())
      setError('')
    } catch { setError('The API is offline. Start the backend to reconnect.') }
  }, [])

  React.useEffect(() => {
    refresh()
    const socket = new WebSocket('ws://127.0.0.1:8000/ws')
    socket.onopen = () => setConnected(true)
    socket.onclose = () => setConnected(false)
    socket.onmessage = () => refresh()
    const timer = window.setInterval(refresh, 6000)
    return () => { socket.close(); window.clearInterval(timer) }
  }, [refresh])

  async function command(device: Device, action: string, value: boolean | number) {
    try {
      const response = await fetch(`${API}/api/devices/${device.device_id}/commands`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, value }),
      })
      if (!response.ok) throw new Error()
      setToast(`${title(device.device_type)} command sent`)
      window.setTimeout(() => setToast(''), 2600)
    } catch { setError('Command could not reach the MQTT broker.') }
  }

  const rooms = [...new Set(devices.map(device => device.room || 'unassigned'))]
  const online = devices.filter(device => device.status === 'online').length
  const active = devices.filter(device => device.latest?.power).length
  const visible = room === 'all' ? devices : devices.filter(device => (device.room || 'unassigned') === room)
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase()

  return <div className="app-shell" id="top">
    <aside className="sidebar">
      <a className="brand" href="#top" aria-label="NEXUS home">
        <span className="brand-mark"><BrandMark /></span><span><b>NEXUS</b><small>SMART HOME SIM</small></span>
      </a>
      <div className="side-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        <a className="nav-item selected" href="#top"><NavGlyph name="overview" />Overview</a>
        <a className="nav-item" href="#devices"><NavGlyph name="devices" />Devices<span className="nav-count">{devices.length || '—'}</span></a>
        <a className="nav-item" href="#rooms"><NavGlyph name="rooms" />Rooms</a>
        <a className="nav-item" href="#activity"><NavGlyph name="activity" />Activity</a>
      </nav>
      <div className="sidebar-spacer" />
      <div className="environment-card">
        <div className="env-head"><span className="env-icon"><NavGlyph name="signal" /></span><span className={connected ? 'mini-dot connected' : 'mini-dot'} /></div>
        <b>Local simulation</b>
        <p>{connected ? 'MQTT stream connected' : 'Waiting for live stream'}</p>
        <div className="env-line"><span>Broker</span><code>127.0.0.1:1883</code></div>
      </div>
      <div className="profile">
        <div className="profile-avatar">N</div><div className="profile-copy"><b>Home manager</b><small>Personal space</small></div><span className="profile-menu">···</span>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><i>/</i><b>Overview</b></div>
        <div className="top-actions"><span className="simulation-pill"><span />SIMULATION MODE</span><div className="top-avatar">N</div></div>
      </header>

      <section className="welcome-row">
        <div><div className="welcome-kicker">{today} · YOUR HOME AT A GLANCE</div><h1>Good to see you<span>.</span></h1><p>Your virtual home is ready. Here’s what’s happening right now.</p></div>
        <a href="#devices" className="jump-button"><NavGlyph name="devices" />Explore devices <span>↗</span></a>
      </section>

      <section className="hero-panel">
        <div className="hero-copy"><div className="hero-label"><span className="hero-live-dot" />DIGITAL HOME · LIVE</div><h2>Everything connected.<br /><em>Nothing out of sight.</em></h2><p>See your simulated devices respond in real time through the NEXUS MQTT network.</p><a href="#devices" className="hero-link">View your devices <span>→</span></a></div>
        <div className="hero-art" aria-hidden="true"><HomeIllustration /></div>
        <div className="hero-index"><span>01</span><i />YOUR SMART HOME</div>
      </section>

      <section className="metric-row" aria-label="Home summary">
        <Metric icon="devices" label="TOTAL DEVICES" value={String(devices.length).padStart(2, '0')} detail="Across your home" tone="mint" />
        <Metric icon="signal" label="ONLINE NOW" value={String(online).padStart(2, '0')} detail={connected ? 'Live connection' : 'Stream reconnecting'} tone="green" />
        <Metric icon="rooms" label="ROOMS" value={String(rooms.length).padStart(2, '0')} detail="Your spaces" tone="blue" />
        <Metric icon="bolt" label="ACTIVE DEVICES" value={String(active).padStart(2, '0')} detail="Lights, fans & locks" tone="amber" />
      </section>

      {error && <div className="connection-banner"><span className="banner-icon">!</span><span>{error}</span><button onClick={refresh}>Retry connection</button></div>}

      <section className="devices-section" id="devices">
        <div className="section-heading" id="rooms"><div><div className="section-eyebrow">YOUR ENVIRONMENT</div><h2>Devices <span>{devices.length}</span></h2></div><div className="stream-state"><span className={connected ? 'stream-dot on' : 'stream-dot'} />{connected ? 'Receiving live updates' : 'Connecting to stream'}</div></div>
        <div className="room-filter" role="tablist" aria-label="Filter devices by room">
          <button className={room === 'all' ? 'room-tab active' : 'room-tab'} onClick={() => setRoom('all')}>All devices <span>{devices.length}</span></button>
          {rooms.map(name => <button key={name} className={room === name ? 'room-tab active' : 'room-tab'} onClick={() => setRoom(name)}>{title(name)} <span>{devices.filter(device => (device.room || 'unassigned') === name).length}</span></button>)}
        </div>
        {visible.length ? <div className="device-grid">{visible.map(device => <DeviceCard key={device.device_id} device={device} onCommand={command} />)}</div> : <div className="empty-state"><div className="empty-art"><HomeIllustration /></div><div className="section-eyebrow">YOUR SPACE IS WAITING</div><h3>No devices to show yet</h3><p>Start the Mosquitto broker and C++ simulator. Your virtual devices will appear here as soon as telemetry arrives.</p><button onClick={refresh}>Check for devices <span>→</span></button></div>}
      </section>

      <section className="activity-strip" id="activity"><div className="activity-icon"><NavGlyph name="activity" /></div><div className="activity-copy"><b>Live activity</b><span>{connected ? 'The dashboard is listening for device telemetry, state changes and command acknowledgements.' : 'Start the API and broker to receive device events here.'}</span></div><div className="activity-status"><span className={connected ? 'stream-dot on' : 'stream-dot'} />{connected ? 'STREAM OPEN' : 'OFFLINE'}</div></section>
      <footer className="page-footer"><span>© NEXUS HOME SIMULATOR</span><span>Built for a connected world <b>✳</b></span></footer>
    </main>
    {toast && <div className="toast"><span>✓</span>{toast}</div>}
  </div>
}

function Metric({ icon, label, value, detail, tone }: { icon: string; label: string; value: string; detail: string; tone: string }) {
  return <article className="metric-card"><span className={`metric-icon ${tone}`}><NavGlyph name={icon} /></span><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-detail">{detail}</div></article>
}

function DeviceCard({ device, onCommand }: { device: Device; onCommand: (device: Device, action: string, value: boolean | number) => void }) {
  const type = device.device_type || 'device'
  const data = device.latest || {}
  const isLock = type === 'smart_lock'
  const isActuator = ['smart_light', 'smart_fan', 'smart_lock'].includes(type)
  const isOn = Boolean(device.state?.power ?? data.power)
  let value = 'Waiting'; let metric = 'No reading yet'
  if (data.temperature_c !== undefined) { value = `${data.temperature_c.toFixed(1)}°`; metric = 'Temperature' }
  else if (data.humidity_pct !== undefined) { value = `${data.humidity_pct.toFixed(0)}%`; metric = 'Humidity' }
  else if (data.motion !== undefined) { value = data.motion ? 'Motion' : 'Clear'; metric = data.motion ? 'Movement detected' : 'No movement' }
  else if (isActuator) { value = isLock ? (isOn ? 'Locked' : 'Unlocked') : (isOn ? 'On' : 'Off'); metric = isLock ? 'Door security' : 'Power state' }
  const timestamp = data.timestamp ? new Date(data.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'
  return <article className={`device-card ${isActuator && isOn ? 'device-active' : ''}`}>
    <div className={`device-artwork ${type}`}><DeviceArt type={type} id={device.device_id} active={type === 'motion_sensor' ? Boolean(data.motion) : isOn} /><div className="artroom"><NavGlyph name="rooms" />{title(device.room || 'unassigned')}</div><span className={device.status === 'online' ? 'device-status online' : 'device-status'}><i />{device.status || 'unknown'}</span></div>
    <div className="device-body"><div className="device-title-row"><div><div className="device-kind">{type.replace(/_/g, ' ').toUpperCase()}</div><h3>{friendlyName(type)}</h3></div><span className="device-menu" aria-hidden="true">···</span></div>
      <div className="device-reading"><div className="reading-value">{value}</div><div className="reading-copy"><b>{metric}</b><span>Updated {timestamp}</span></div></div>
      <div className="device-footer"><div className="battery"><BatteryIcon /><span>{data.battery_pct ?? '—'}% battery</span></div>{isActuator && <button className={`control-button ${isOn ? 'switched-on' : ''}`} onClick={() => onCommand(device, isLock ? 'set_locked' : 'set_power', !isOn)} aria-label={`${isOn ? (isLock ? 'Unlock' : 'Turn off') : (isLock ? 'Lock' : 'Turn on')} ${friendlyName(type)}`}><span>{isLock ? (isOn ? 'Unlock' : 'Lock') : (isOn ? 'Turn off' : 'Turn on')}</span><span className="control-arrow">↗</span></button>}</div>
    </div>
  </article>
}

function friendlyName(type: string) {
  const names: Record<string, string> = { temperature_sensor: 'Climate sensor', humidity_sensor: 'Humidity sensor', motion_sensor: 'Motion sensor', smart_light: 'Pendant light', smart_fan: 'Stand fan', smart_lock: 'Smart door lock' }
  return names[type] || title(type)
}

function DeviceArt({ type, id, active }: { type: string; id: string; active: boolean }) {
  const key = `art-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
  return <svg className="device-drawing" viewBox="0 0 320 210" role="img" aria-label={`${friendlyName(type)} illustration`}>
    <defs>
      <linearGradient id={`${key}-body`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#dce6df"/></linearGradient>
      <linearGradient id={`${key}-dark`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#36483f"/><stop offset="1" stopColor="#15271f"/></linearGradient>
      <linearGradient id={`${key}-glow`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f7e9ad"/><stop offset="1" stopColor="#e5b650"/></linearGradient>
      <filter id={`${key}-shadow`} x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="9" stdDeviation="8" floodColor="#536456" floodOpacity=".18"/></filter>
    </defs>
    <ellipse cx="160" cy="184" rx="91" ry="11" fill="#445847" opacity=".10" />
    {type === 'temperature_sensor' && <g filter={`url(#${key}-shadow)`}><rect x="112" y="24" width="96" height="143" rx="28" fill={`url(#${key}-body)`}/><rect x="126" y="43" width="68" height="82" rx="15" fill={`url(#${key}-dark)`}/><text x="160" y="91" textAnchor="middle" fill="#e6f5e9" fontSize="27" fontFamily="Arial">24.8°</text><circle cx="160" cy="143" r="4" fill="#66bd91"/><path d="M90 168c15 7 34 11 70 11s55-4 70-11" fill="none" stroke="#8ba18d" strokeWidth="2" opacity=".45"/></g>}
    {type === 'humidity_sensor' && <g filter={`url(#${key}-shadow)`}><rect x="103" y="35" width="114" height="129" rx="26" fill={`url(#${key}-body)`}/><rect x="119" y="51" width="82" height="80" rx="18" fill="#f8fbf7"/><circle cx="160" cy="88" r="26" fill="none" stroke="#dce9df" strokeWidth="7"/><path d="M160 62a26 26 0 0 1 24 16" fill="none" stroke="#5cae87" strokeWidth="7" strokeLinecap="round"/><path d="M160 72c-10 13-13 19-13 24a13 13 0 0 0 26 0c0-5-4-11-13-24Z" fill="#61b992"/><circle cx="160" cy="145" r="3.5" fill="#62b48b"/></g>}
    {type === 'motion_sensor' && <g filter={`url(#${key}-shadow)`}><path d="M85 119c5-40 35-71 75-71s70 31 75 71H85Z" fill={`url(#${key}-body)`}/><path d="M103 114c5-29 27-51 57-51s52 22 57 51h-22c-5-18-18-31-35-31s-30 13-35 31h-22Z" fill="#f9fcf9"/><ellipse cx="160" cy="124" rx="92" ry="13" fill="#d2ded5"/><ellipse cx="160" cy="119" rx="88" ry="13" fill="#edf3ee"/><circle cx="160" cy="124" r="5" fill={active ? '#7acb7a' : '#8fa996'}/><path d="M91 90c18-38 49-58 69-58m69 58c-18-38-49-58-69-58" fill="none" stroke="#88a18d" strokeWidth="1.5" strokeDasharray="3 5" opacity=".5"/></g>}
    {type === 'smart_light' && <g filter={`url(#${key}-shadow)`}><path d="M104 77h112l-18 48h-76l-18-48Z" fill={`url(#${key}-glow)`} opacity={active ? 1 : .7}/><path d="M104 77h112l-18 48h-76l-18-48Z" fill="#f6e8b4"/><ellipse cx="160" cy="77" rx="56" ry="13" fill="#fff0be"/><path d="M160 125v43" stroke="#35483e" strokeWidth="5" strokeLinecap="round"/><path d="M136 169h48" stroke="#35483e" strokeWidth="6" strokeLinecap="round"/><path d="M117 68c12-16 29-24 43-24s31 8 43 24" fill="none" stroke="#8da08c" strokeWidth="1.5" strokeDasharray="3 4" opacity=".7"/></g>}
    {type === 'smart_fan' && <g filter={`url(#${key}-shadow)`}><path d="M151 133h18v39h-18z" fill="#8d9b8b"/><path d="M134 173h52" stroke="#35483e" strokeWidth="7" strokeLinecap="round"/><circle cx="160" cy="82" r="58" fill={`url(#${key}-body)`}/><circle cx="160" cy="82" r="48" fill="#edf3ee" stroke="#c3d0c4" strokeWidth="2"/><circle cx="160" cy="82" r="7" fill="#55675a"/><path d="M160 82c-4-24 5-37 15-35 15 3 7 20-15 35Zm0 0c23-8 38-1 35 10-4 15-21 7-35-10Zm0 0c8 23 1 38-10 35-15-4-7-21 10-35Zm0 0c-23 8-38 1-35-10 4-15 21-7 35 10Z" fill="#90ad97" opacity=".9"/></g>}
    {type === 'smart_lock' && <g filter={`url(#${key}-shadow)`}><rect x="112" y="24" width="96" height="153" rx="22" fill={`url(#${key}-dark)`}/><rect x="124" y="38" width="72" height="117" rx="17" fill="#253a30" stroke="#647b69" strokeWidth="1.4"/><path d="M145 81V65a15 15 0 0 1 30 0v16" fill="none" stroke="#d0dbce" strokeWidth="6" strokeLinecap="round"/><rect x="137" y="78" width="46" height="42" rx="9" fill="#e5eee5"/><circle cx="160" cy="95" r="5" fill="#395447"/><path d="M160 99v9" stroke="#395447" strokeWidth="3" strokeLinecap="round"/><circle cx="160" cy="139" r="2.8" fill={active ? '#8cdb9a' : '#bfcebf'}/><path d="M208 62h9v78h-9" fill="#6d7f70"/></g>}
  </svg>
}

function HomeIllustration() {
  return <svg viewBox="0 0 470 300" className="home-illustration" role="img" aria-label="Illustration of a connected smart home">
    <defs><linearGradient id="home-wall" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e7f0dc"/><stop offset="1" stopColor="#b9d1b8"/></linearGradient><linearGradient id="home-roof" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d9e6c7"/><stop offset="1" stopColor="#9eb99f"/></linearGradient><filter id="home-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="15" stdDeviation="12" floodColor="#061d18" floodOpacity=".3"/></filter></defs>
    <ellipse cx="242" cy="263" rx="173" ry="18" fill="#061d18" opacity=".17"/>
    <g filter="url(#home-shadow)"><path d="m82 127 151-88 155 88v120H82V127Z" fill="url(#home-wall)"/><path d="m61 127 172-101 177 101-19 15-158-91-153 91-19-15Z" fill="url(#home-roof)"/><path d="M137 151h70v96h-70z" fill="#66836c"/><path d="M147 161h50v86h-50z" fill="#304e3d"/><path d="M232 145h79v52h-79z" fill="#38584a"/><path d="M241 154h61v34h-61z" fill="#a9c8aa"/><path d="M242 155v33m30-34v34" stroke="#e2ecdc" strokeWidth="3"/><path d="M333 174h37v73h-37z" fill="#819e83"/><path d="M342 185h20v30h-20z" fill="#d5e6d0"/><path d="M335 123c0-13 10-23 23-23s23 10 23 23v23h-46v-23Z" fill="#f3df9f"/><path d="M358 86v16" stroke="#d6e6ca" strokeWidth="3"/><circle cx="358" cy="82" r="5" fill="#daf0bd"/></g>
    <path d="M95 83c38-38 85-57 138-57s100 19 138 57" fill="none" stroke="#d7f4a1" strokeWidth="1.4" strokeDasharray="3 7" opacity=".75"/><circle cx="95" cy="83" r="4" fill="#d7f4a1"/><circle cx="371" cy="83" r="4" fill="#d7f4a1"/><path d="M70 207c-25-10-32-31-24-51 15 8 26 19 24 51Zm0 0c-9-18-4-39 13-50 8 17 6 34-13 50Z" fill="#79a586"/><path d="M405 224c-22-10-26-30-16-47 13 8 22 20 16 47Zm0 0c-4-18 3-36 20-43 5 17 1 32-20 43Z" fill="#6d9677"/>
  </svg>
}

function BrandMark() { return <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.5 28 9.2v13.6L16 29.5 4 22.8V9.2L16 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.7"/><path d="m10 19 6-10 6 10m-9-3h6m-9 6h12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg> }
function NavGlyph({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
    devices: <><rect x="7" y="2.5" width="10" height="19" rx="3"/><path d="M10 6h4m-2 12h.01"/></>,
    rooms: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z"/></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
    signal: <><path d="M3 9a13 13 0 0 1 18 0M6.5 12.5a8 8 0 0 1 11 0M10 16a3 3 0 0 1 4 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/></>,
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>,
  }
  return <svg className="nav-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.devices}</svg>
}
function BatteryIcon() { return <svg className="battery-icon" viewBox="0 0 20 12" aria-hidden="true"><rect x=".7" y="1" width="16" height="10" rx="2.3" fill="none" stroke="currentColor" strokeWidth="1.4"/><path d="M18 4v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><rect x="3" y="3.2" width="10" height="5.6" rx="1" fill="currentColor"/></svg> }

createRoot(document.getElementById('root')!).render(<App />)
