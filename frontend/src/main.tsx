import React from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import './product.css'
import './views.css'

type Telemetry = { device_id?: string; device_type?: string; room?: string; sequence?: number; received_at?: string; temperature_c?: number; humidity_pct?: number; motion?: boolean; power?: boolean; battery_pct?: number; level?: number; timestamp?: string }
type Device = { device_id: string; device_type?: string; room?: string; status?: string; latest?: Telemetry | null; state?: Record<string, unknown> | null; updated_at?: string }
type View = 'welcome' | 'overview' | 'devices' | 'rooms' | 'activity' | 'guide'
const API = 'http://127.0.0.1:8000'
const title = (value = '') => value.replace(/_/g, ' ').replace(/\b\w/g, (letter: string) => letter.toUpperCase())

function App() {
  const [devices, setDevices] = React.useState<Device[]>([])
  const [telemetry, setTelemetry] = React.useState<Telemetry[]>([])
  const [connected, setConnected] = React.useState(false)
  const [error, setError] = React.useState('')
  const [room, setRoom] = React.useState('all')
  const [toast, setToast] = React.useState('')
  const [view, setView] = React.useState<View>('welcome')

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
    const fetchHistory = async () => {
      try { const response = await fetch(`${API}/api/telemetry?limit=120`); if (response.ok) setTelemetry(await response.json()) } catch { /* connection status is shown by refresh */ }
    }
    fetchHistory()
    const socket = new WebSocket('ws://127.0.0.1:8000/ws')
    socket.onopen = () => setConnected(true)
    socket.onclose = () => setConnected(false)
    socket.onmessage = () => { refresh(); fetchHistory() }
    const timer = window.setInterval(() => { refresh(); fetchHistory() }, 6000)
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

  const rooms = [...new Set(['living_room', 'bedroom', 'kitchen', 'entrance', ...devices.map(device => device.room || 'unassigned')])]
  const online = devices.filter(device => device.status === 'online').length
  const active = devices.filter(device => device.latest?.power).length
  const visible = room === 'all' ? devices : devices.filter(device => (device.room || 'unassigned') === room)
  const pageNames: Record<View, string> = { welcome: 'Welcome', overview: 'Home overview', devices: 'Devices', rooms: 'Rooms', activity: 'Activity & analysis', guide: 'Quick guide' }
  if (view === 'welcome') return <WelcomePage onEnter={() => setView('overview')} onGuide={() => setView('guide')} devices={devices} />

  return <div className="app-shell" id="top">
    <aside className="sidebar">
      <button className="brand brand-button" onClick={() => setView('overview')} aria-label="NEXUS home">
        <span className="brand-mark"><BrandMark /></span><span><b>NEXUS</b><small>SMART HOME SIM</small></span>
      </button>
      <div className="side-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        {(['overview', 'devices', 'rooms', 'activity'] as const).map(item => <button key={item} className={`nav-item ${view === item ? 'selected' : ''}`} onClick={() => setView(item)}><NavGlyph name={item === 'overview' ? 'overview' : item} />{title(item)}{item === 'devices' && <span className="nav-count">{devices.length || '—'}</span>}</button>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="environment-card">
        <div className="env-head"><span className="env-icon"><NavGlyph name="signal" /></span><span className={connected ? 'mini-dot connected' : 'mini-dot'} /></div>
        <b>Local simulation</b>
        <p>{connected ? 'MQTT stream connected' : 'Waiting for live stream'}</p>
        <div className="env-line"><span>Broker</span><code>127.0.0.1:1883</code></div>
      </div>
      <button className="guide-nav" onClick={() => setView('guide')}><NavGlyph name="help" /><span>How to use NEXUS</span><span>↗</span></button>
      <div className="profile">
        <div className="profile-avatar">N</div><div className="profile-copy"><b>Home manager</b><small>Personal space</small></div><span className="profile-menu">···</span>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="breadcrumb"><span>NEXUS Home</span><i>/</i><b>{pageNames[view]}</b></div>
        <div className="top-actions"><span className="simulation-pill"><span />SIMULATION MODE</span><button className="top-help" onClick={() => setView('guide')} aria-label="Open quick guide"><NavGlyph name="help" /></button><div className="top-avatar">N</div></div>
      </header>
      {error && <div className="connection-banner"><span className="banner-icon">!</span><span>{error}</span><button onClick={refresh}>Retry connection</button></div>}
      {view === 'overview' && <OverviewView devices={devices} online={online} rooms={rooms} active={active} connected={connected} onNavigate={setView} />}
      {view === 'devices' && <DevicesView devices={visible} allDevices={devices} rooms={rooms} room={room} setRoom={setRoom} onCommand={command} connected={connected} />}
      {view === 'rooms' && <RoomsView devices={devices} rooms={rooms} onOpenRoom={name => { setRoom(name); setView('devices') }} />}
      {view === 'activity' && <ActivityView telemetry={telemetry} devices={devices} connected={connected} />}
      {view === 'guide' && <GuideView onStart={() => setView('overview')} />}
      <footer className="page-footer"><span>© NEXUS HOME SIMULATOR</span><span>Built for a connected world <b>✳</b></span></footer>
    </main>
    {toast && <div className="toast"><span>✓</span>{toast}</div>}
  </div>
}

function WelcomePage({ onEnter, onGuide, devices }: { onEnter: () => void; onGuide: () => void; devices: Device[] }) {
  return <div className="entry-page"><header className="entry-header"><div className="entry-brand"><span className="entry-mark"><BrandMark /></span><span><b>NEXUS</b><small>HOME SIMULATOR</small></span></div><span className="entry-local"><i />LOCAL · NO ACCOUNT NEEDED</span></header>
    <main className="entry-main"><div className="entry-copy"><div className="entry-kicker">A CONNECTED HOME, MADE VISIBLE</div><h1>Your home,<br /><em>in motion.</em></h1><p>Explore a live smart home simulation. Watch virtual devices report, respond and work together—no hardware required.</p><div className="entry-actions"><button className="entry-primary" onClick={onEnter}>Enter the simulation <span>→</span></button><button className="entry-secondary" onClick={onGuide}>First time here? Read the guide</button></div><div className="entry-points"><span><i />{devices.length} virtual devices</span><span><i />{new Set(devices.map(device=>device.room)).size} occupied rooms</span><span><i />Live MQTT stream</span></div></div>
      <div className="entry-visual"><div className="entry-visual-head"><span>LIVE HOME MAP</span><span><i />{devices.filter(device => device.status === 'online').length} ONLINE</span></div><HousePlan devices={devices} /><div className="entry-map-caption"><b>One home. Every signal.</b><span>Telemetry and device state, mapped to the rooms they belong to.</span></div></div>
    </main><footer className="entry-footer"><span>NEXUS IoT · SOFTWARE-DEFINED LIVING</span><span>SIMULATED ENVIRONMENT <i>●</i></span></footer>
  </div>
}

function OverviewView({ devices, online, rooms, active, connected, onNavigate }: { devices: Device[]; online: number; rooms: string[]; active: number; connected: boolean; onNavigate: (view: View) => void }) {
  return <>
    <section className="welcome-row"><div><div className="welcome-kicker">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase()} · YOUR HOME AT A GLANCE</div><h1>Good to see you<span>.</span></h1><p>Your virtual home is ready. Here’s what’s happening right now.</p></div><button className="jump-button" onClick={() => onNavigate('devices')}><NavGlyph name="devices" />Explore devices <span>↗</span></button></section>
    <section className="metric-row"><Metric icon="devices" label="TOTAL DEVICES" value={String(devices.length).padStart(2, '0')} detail="Across your home" tone="mint"/><Metric icon="signal" label="ONLINE NOW" value={String(online).padStart(2, '0')} detail={connected ? 'Live connection' : 'Stream reconnecting'} tone="green"/><Metric icon="rooms" label="ROOMS" value={String(rooms.length).padStart(2, '0')} detail="Your spaces" tone="blue"/><Metric icon="bolt" label="ACTIVE DEVICES" value={String(active).padStart(2, '0')} detail="Lights, fans & locks" tone="amber"/></section>
    <div className="overview-grid"><section className="plan-card"><div className="panel-heading"><div><div className="section-eyebrow">SPATIAL VIEW</div><h2>Your home map</h2><p>Top-down view · live device locations</p></div><button className="text-action" onClick={() => onNavigate('rooms')}>Explore rooms <span>→</span></button></div><HousePlan devices={devices}/><div className="plan-legend"><span><i className="legend-online"/>Online device</span><span><i className="legend-room"/>Room boundary</span><span className="plan-source">Illustrative floor plan</span></div></section>
      <aside className="overview-rail"><section className="home-health"><div className="section-eyebrow">CONNECTION STATUS</div><div className="health-title"><span className={connected ? 'health-orb good' : 'health-orb'}><NavGlyph name="signal"/></span><div><b>{connected ? 'All systems connected' : 'Waiting for connection'}</b><small>{connected ? 'The live stream is flowing.' : 'The API is trying to reconnect.'}</small></div></div><div className="health-detail"><span>MQTT broker</span><b><i className={connected ? 'health-dot on' : 'health-dot'}/>{connected ? 'Connected' : 'Connecting'}</b></div><div className="health-detail"><span>Virtual home</span><b>{online} of {devices.length} online</b></div></section>
        <section className="recent-panel"><div className="recent-heading"><div><div className="section-eyebrow">AT A GLANCE</div><h3>Your devices</h3></div><button className="small-arrow" onClick={() => onNavigate('devices')} aria-label="Open devices">↗</button></div>{devices.slice(0,4).map(device => <button key={device.device_id} className="recent-device" onClick={() => onNavigate('devices')}><span className={`recent-glyph ${device.device_type}`}><NavGlyph name={device.device_type?.includes('sensor') ? 'signal' : 'devices'}/></span><span className="recent-copy"><b>{friendlyName(device.device_type || '')}</b><small>{title(device.room || 'unassigned')}</small></span><span className={device.status === 'online' ? 'recent-state on' : 'recent-state'}><i/>{device.status || 'unknown'}</span></button>)}</section>
      </aside></div>
  </>
}

function DevicesView({ devices, allDevices, rooms, room, setRoom, onCommand, connected }: { devices: Device[]; allDevices: Device[]; rooms: string[]; room: string; setRoom: (room: string) => void; onCommand: (device: Device, action: string, value: boolean | number) => void; connected: boolean }) {
  return <section className="page-view"><PageHeading kicker="LIVE INVENTORY" title="Devices" description="Inspect each virtual device, its latest reading and its reported state." trailing={<div className="page-live"><i className={connected ? 'stream-dot on' : 'stream-dot'}/>{connected ? 'Live' : 'Offline'}</div>}/><div className="room-filter view-filter"><button className={room === 'all' ? 'room-tab active' : 'room-tab'} onClick={() => setRoom('all')}>All devices <span>{allDevices.length}</span></button>{rooms.map(name => <button key={name} className={room === name ? 'room-tab active' : 'room-tab'} onClick={() => setRoom(name)}>{title(name)} <span>{allDevices.filter(device => (device.room || 'unassigned') === name).length}</span></button>)}</div>{devices.length ? <div className="device-grid">{devices.map(device => <DeviceCard key={device.device_id} device={device} onCommand={onCommand}/>)}</div> : <EmptyView/>}</section>
}

function RoomsView({ devices, rooms, onOpenRoom }: { devices: Device[]; rooms: string[]; onOpenRoom: (room: string) => void }) {
  return <section className="page-view"><PageHeading kicker="SPACES & PLACEMENT" title="Rooms" description="See how the simulation is arranged. Select a room to inspect its devices."/><div className="rooms-layout"><div className="rooms-plan"><div className="panel-heading"><div><div className="section-eyebrow">HOME FLOOR PLAN</div><h2>Device placement</h2></div><span className="plan-badge">TOP VIEW</span></div><HousePlan devices={devices}/><div className="plan-legend"><span><i className="legend-online"/>Live device</span><span><i className="legend-room"/>Room boundary</span></div></div><div className="room-list">{rooms.map(name => { const placed = devices.filter(device => (device.room || 'unassigned') === name); return <button className="room-card" key={name} onClick={() => onOpenRoom(name)}><span className={`room-card-art room-${name}`}><RoomSketch room={name}/></span><span className="room-card-info"><span className="section-eyebrow">ROOM</span><b>{title(name)}</b><small>{placed.length} device{placed.length === 1 ? '' : 's'} · {placed.filter(device => device.status === 'online').length} online</small></span><span className="room-open">↗</span></button> })}</div></div></section>
}

type ChartPoint = { sequence: number; time: string; temperature?: number; humidity?: number }
function TelemetryChart({ data }: { data: ChartPoint[] }) {
  const left = 48, right = 708, top = 20, bottom = 218
  const x = (index: number) => data.length < 2 ? (left + right) / 2 : left + index * (right - left) / (data.length - 1)
  const tempY = (value: number) => bottom - ((value - 10) / 30) * (bottom - top)
  const humidityY = (value: number) => bottom - (value / 100) * (bottom - top)
  const makePath = (key: 'temperature' | 'humidity', project: (value: number) => number) => data.reduce((path, point, index) => point[key] === undefined ? path : `${path}${path ? ' L' : 'M'} ${x(index).toFixed(1)} ${project(point[key] as number).toFixed(1)}`, '')
  return <div className="chart-wrap"><svg viewBox="0 0 760 258" preserveAspectRatio="none" role="img" aria-label="Recent simulated temperature and humidity readings over time">
    {[0,1,2,3].map(index=>{const y=top+index*(bottom-top)/3;return <g key={index}><line x1={left} x2={right} y1={y} y2={y} className="chart-gridline"/><text x="8" y={y+3} className="chart-axis-label">{40-index*10}°</text><text x="719" y={y+3} className="chart-axis-label">{100-index*33}%</text></g>})}
    <path d={makePath('humidity',humidityY)} className="chart-line humidity-line"/><path d={makePath('temperature',tempY)} className="chart-line temperature-line"/>
    {data.map((point,index)=><g key={point.sequence}>{point.temperature!==undefined&&<circle cx={x(index)} cy={tempY(point.temperature)} r="2.8" className="chart-dot temperature-dot"><title>{point.time} · {point.temperature.toFixed(1)}°C</title></circle>}{point.humidity!==undefined&&<circle cx={x(index)} cy={humidityY(point.humidity)} r="2.8" className="chart-dot humidity-dot"><title>{point.time} · {point.humidity.toFixed(0)}% humidity</title></circle>}{(index===0||index===data.length-1||index%Math.ceil(data.length/5)===0)&&<text x={x(index)} y="246" textAnchor="middle" className="chart-time-label">{point.time}</text>}</g>)}
    </svg></div>
}

function ActivityView({ telemetry, devices, connected }: { telemetry: Telemetry[]; devices: Device[]; connected: boolean }) {
  const series = React.useMemo(() => {
    const points = new Map<number, ChartPoint>()
    for (const entry of telemetry) {
      const sequence = entry.sequence ?? points.size
      const point = points.get(sequence) || { sequence, time: new Date(entry.timestamp || entry.received_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
      if (entry.temperature_c !== undefined) point.temperature = entry.temperature_c
      if (entry.humidity_pct !== undefined) point.humidity = entry.humidity_pct
      points.set(sequence, point)
    }
    return [...points.values()].sort((a,b) => a.sequence - b.sequence).slice(-35)
  }, [telemetry])
  const temperatures = telemetry.filter(item => item.temperature_c !== undefined).map(item => item.temperature_c as number)
  const humidities = telemetry.filter(item => item.humidity_pct !== undefined).map(item => item.humidity_pct as number)
  const average = (items: number[]) => items.length ? (items.reduce((sum, value) => sum + value, 0) / items.length).toFixed(1) : '—'
  return <section className="page-view"><PageHeading kicker="TELEMETRY & EVENTS" title="Activity & analysis" description="Read recent sensor trends and see what your virtual devices have reported." trailing={<div className="page-live"><i className={connected ? 'stream-dot on' : 'stream-dot'}/>{connected ? 'Streaming live' : 'Stream offline'}</div>}/>
    <div className="analysis-summary"><Metric icon="activity" label="READINGS STORED" value={String(telemetry.length).padStart(2,'0')} detail="Recent telemetry" tone="mint"/><Metric icon="bolt" label="AVG. TEMPERATURE" value={temperatures.length ? `${average(temperatures)}°` : '—'} detail="Across retained readings" tone="amber"/><Metric icon="signal" label="AVG. HUMIDITY" value={humidities.length ? `${average(humidities)}%` : '—'} detail="Across retained readings" tone="blue"/></div>
    <div className="analysis-layout"><section className="chart-panel"><div className="panel-heading"><div><div className="section-eyebrow">SENSOR HISTORY</div><h2>Temperature & humidity</h2><p>Grouped by simulator sequence · recent 35 cycles</p></div><div className="chart-legend"><span><i className="temp-key"/>Temperature</span><span><i className="humidity-key"/>Humidity</span></div></div>{series.length ? <TelemetryChart data={series}/> : <div className="chart-empty"><span className="chart-empty-mark"><NavGlyph name="activity"/></span><b>Waiting for sensor history</b><p>Keep the simulator and backend running. Readings will build this chart as they arrive.</p></div>}</section>
      <section className="event-panel"><div className="panel-heading"><div><div className="section-eyebrow">LATEST EVENTS</div><h2>Device activity</h2></div><span className="event-count">{Math.min(telemetry.length, 12)} recent</span></div><div className="event-list">{telemetry.slice(-12).reverse().map((event,index) => <div className="event-row" key={`${event.device_id}-${event.sequence}-${index}`}><span className={`event-marker ${event.device_type?.includes('sensor') ? 'sensor-event' : 'actuator-event'}`}><NavGlyph name={event.device_type?.includes('sensor') ? 'signal' : 'devices'}/></span><div className="event-copy"><b>{friendlyName(event.device_type || '')}</b><span>{event.temperature_c !== undefined ? `Temperature ${event.temperature_c.toFixed(1)}°C` : event.humidity_pct !== undefined ? `Humidity ${event.humidity_pct.toFixed(0)}%` : event.motion !== undefined ? (event.motion ? 'Motion detected' : 'Area clear') : `Power ${event.power ? 'on' : 'off'}`}</span><small>{title(event.room || 'unassigned')}</small></div><time>{event.timestamp ? new Date(event.timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '—'}</time></div>)}</div>{!telemetry.length && <div className="events-empty">No device events received yet.</div>}</section></div>
    <div className="analysis-note"><span>i</span><p>These charts show simulated sensor values stored by the local backend. They are useful for exploring device behaviour; they are not measurements from a physical home.</p></div>
  </section>
}

function GuideView({ onStart }: { onStart: () => void }) {
  const steps = [{ number:'01', title:'Start the MQTT broker', command:"mosquitto -c infrastructure/mosquitto/mosquitto.conf -v", note:'Keep this terminal open. The broker routes device messages on localhost:1883.' },{ number:'02', title:'Run the C++ devices', command:'.\\device-simulator\\build\\Release\\nexus-device-simulator.exe', note:'The simulator publishes readings and listens for controls.'},{ number:'03', title:'Start the Python API', command:'backend\\.venv\\Scripts\\python.exe backend\\run.py', note:'The API stores readings and forwards live events to the dashboard.'},{ number:'04', title:'Open the dashboard', command:'http://127.0.0.1:5173', note:'Explore rooms, review sensor trends, and send commands to lights, fans and locks.'}]
  return <section className="page-view"><PageHeading kicker="GETTING STARTED" title="Quick guide" description="A short path from a fresh terminal to a live virtual home."/><div className="guide-banner"><span className="guide-logo"><BrandMark/></span><div><b>No account or hardware required</b><p>NEXUS runs locally on your Windows machine. Start the services in order, then use the dashboard to observe and control the simulation.</p></div></div><div className="guide-steps">{steps.map(step=><article className="guide-step" key={step.number}><div className="guide-number">{step.number}</div><div className="guide-step-copy"><h3>{step.title}</h3><p>{step.note}</p><code>{step.command}</code></div></article>)}</div><section className="guide-concepts"><div className="section-eyebrow">HOW THE PIECES CONNECT</div><div className="flow-row"><span>C++ virtual devices</span><b>→</b><span>Mosquitto MQTT</span><b>→</b><span>Python API</span><b>→</b><span>NEXUS dashboard</span></div><p>Sensor readings travel to the API and appear in Activity. Commands travel back through MQTT; the device then publishes its resulting state.</p></section><button className="guide-start" onClick={onStart}>Go to home overview <span>→</span></button></section>
}

function PageHeading({ kicker, title: heading, description, trailing }: { kicker: string; title: string; description: string; trailing?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="section-eyebrow">{kicker}</div><h1>{heading}</h1><p>{description}</p></div>{trailing}</div>
}

function EmptyView() { return <div className="empty-state"><div className="section-eyebrow">YOUR SPACE IS WAITING</div><h3>No devices to show in this room</h3><p>Start the Mosquitto broker and C++ simulator. Devices will appear as soon as telemetry arrives.</p></div> }

function HousePlan({ devices }: { devices: Device[] }) {
  const positions: Record<string, {x:number;y:number;label:string}> = { temperature_sensor:{x:150,y:123,label:'CLIMATE'}, smart_light:{x:304,y:183,label:'LIGHT'}, humidity_sensor:{x:475,y:254,label:'HUMIDITY'}, smart_fan:{x:617,y:299,label:'FAN'}, motion_sensor:{x:155,y:317,label:'MOTION'}, smart_lock:{x:333,y:317,label:'LOCK'} }
  return <svg className="house-plan" viewBox="0 0 760 430" role="img" aria-label="Top-down floor plan showing living room, kitchen, bedroom and entrance with virtual devices">
    <rect x="22" y="16" width="716" height="398" rx="14" fill="#f7f8f4" stroke="#dfe6dc" strokeWidth="2"/>
    <path d="M31 24h360v204H31Zm364 0h334v144H395Zm0 148h334v207H395ZM31 232h360v143H31Z" fill="#f1f3ee" stroke="#aebcaf" strokeWidth="5" strokeLinejoin="round"/>
    <path d="M391 27v52m0 48v42m0 30v57m0 41v73M34 228h50m75 0h49m47 0h53m43 0h38m-355 6v54m0 45v40m359-207h54m47 0h68m41 0h121" fill="none" stroke="#f7f8f4" strokeWidth="7"/>
    <g className="floor-room-name"><text x="50" y="51">LIVING ROOM</text><text x="416" y="50">KITCHEN</text><text x="416" y="204">BEDROOM</text><text x="50" y="263">ENTRANCE</text></g>
    <g className="floor-furniture living-furniture"><rect x="61" y="80" width="105" height="44" rx="9"/><path d="M70 88h87M70 116h87M82 81v42m65-42v42"/><rect x="92" y="147" width="90" height="43" rx="20"/><circle cx="137" cy="168" r="3"/><rect x="255" y="77" width="80" height="49" rx="8"/><path d="M268 86h54v30h-54zM262 134h65"/></g>
    <g className="floor-furniture kitchen-furniture"><rect x="421" y="71" width="105" height="24" rx="4"/><rect x="548" y="38" width="118" height="22" rx="4"/><rect x="561" y="88" width="92" height="46" rx="6"/><circle cx="580" cy="108" r="5"/><circle cx="635" cy="108" r="5"/><path d="M438 72v22m19-22v22m19-22v22m19-22v22m87-56v18m20-18v18m20-18v18"/></g>
    <g className="floor-furniture bedroom-furniture"><rect x="437" y="226" width="147" height="102" rx="8"/><path d="M447 236h127v20H447zM448 265h126v53H448z"/><rect x="613" y="232" width="53" height="42" rx="5"/><path d="M624 244h31m-31 10h31"/><rect x="614" y="291" width="49" height="27" rx="4"/></g>
    <g className="floor-furniture entrance-furniture"><rect x="66" y="298" width="102" height="32" rx="5"/><path d="M77 307h80m-80 12h56"/><circle cx="289" cy="324" r="22"/><path d="M289 302v44m-22-22h44"/><rect x="336" y="282" width="34" height="51" rx="3"/></g>
    <g className="floor-doors"><path d="M354 228a38 38 0 0 1 38 38M391 168a37 37 0 0 1 37 37M120 374a38 38 0 0 0 38-38M343 374a32 32 0 0 1 32-32"/></g>
    {devices.map(device=>{const p=positions[device.device_type||''];if(!p)return null;return <g className={`map-device ${device.status==='online'?'online':''}`} key={device.device_id}><title>{friendlyName(device.device_type||'')} · {title(device.room||'unassigned')} · {device.status||'unknown'}</title><circle className="map-device-ring" cx={p.x} cy={p.y} r="15"/><circle className="map-device-dot" cx={p.x} cy={p.y} r="4"/><text x={p.x+20} y={p.y+3}>{p.label}</text></g>})}
  </svg>
}

function RoomSketch({ room }: { room: string }) { return <svg viewBox="0 0 180 90" aria-hidden="true"><rect x="8" y="7" width="164" height="76" rx="8" fill="#f1f3ed" stroke="#ced8cd" strokeWidth="2"/>{room==='living_room'?<><rect x="23" y="22" width="58" height="17" rx="5"/><rect x="38" y="52" width="55" height="17" rx="8"/><rect x="111" y="22" width="43" height="30" rx="5"/></>:room==='bedroom'?<><rect x="35" y="20" width="72" height="49" rx="6"/><path d="M43 27h56v10H43z" fill="#dce5d8" stroke="#bac8b8"/><rect x="122" y="25" width="28" height="24" rx="4"/></>:room==='kitchen'?<><path d="M23 23h62v14H23zm0 14v32h14V37m48 0v32H71V37"/><rect x="105" y="24" width="47" height="43" rx="5"/><circle cx="117" cy="43" r="4"/><circle cx="140" cy="43" r="4"/></>:<><rect x="24" y="50" width="72" height="16" rx="3"/><circle cx="129" cy="45" r="19"/><rect x="144" y="23" width="15" height="34" rx="2"/></>}</svg> }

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
  const line = '#405d4a', light = '#edf2ea', dark = '#31523e', signal = active ? '#79a64f' : '#a0aea0'
  return <svg className="device-drawing" viewBox="0 0 240 150" role="img" aria-label={`${friendlyName(type)} ${id}`} fill="none" stroke={line} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="120" cy="132" rx="67" ry="5" fill="#dce4db" stroke="none"/>
    {type === 'temperature_sensor' && <g><rect x="91" y="21" width="58" height="100" rx="10" fill="#fff"/><rect x="100" y="31" width="40" height="53" rx="5" fill={light}/><path d="M115 67V48a5 5 0 0 1 10 0v19a10 10 0 1 1-10 0Z" stroke={dark}/><path d="M120 57v16" stroke={signal} strokeWidth="3"/><circle cx="120" cy="104" r="3" fill={signal} stroke="none"/></g>}
    {type === 'humidity_sensor' && <g><rect x="88" y="26" width="64" height="95" rx="10" fill="#fff"/><rect x="98" y="36" width="44" height="48" rx="5" fill={light}/><path d="M120 46c-10 13-13 19-13 24a13 13 0 0 0 26 0c0-5-4-11-13-24Z" fill={signal} stroke="none"/><path d="M109 97h22m-18 8h14" stroke="#a7b5a8"/></g>}
    {type === 'motion_sensor' && <g><path d="M77 99c4-30 22-49 43-49s39 19 43 49H77Z" fill="#fff"/><path d="M87 91c7-21 18-31 33-31s26 10 33 31" stroke="#a8b6a9"/><ellipse cx="120" cy="100" rx="53" ry="10" fill={light}/><circle cx="120" cy="100" r="4" fill={signal} stroke="none"/><path d="M94 42c7-8 16-12 26-12m26 12c-7-8-16-12-26-12" stroke="#9cab9d"/></g>}
    {type === 'smart_light' && <g><path d="M120 19v39"/><path d="M88 58h64l-10 31H98L88 58Z" fill={active ? '#f4e6b1' : '#f5f2e7'}/><path d="M98 90h44m-22 0v31m-18 0h36"/><path d="M102 49a23 23 0 0 1 36 0" stroke="#9cab9d"/><circle cx="120" cy="38" r="3" fill={signal} stroke="none"/></g>}
    {type === 'smart_fan' && <g><circle cx="120" cy="61" r="37" fill="#fff"/><circle cx="120" cy="61" r="29" stroke="#a8b6a9"/><path d="M120 61c-4-15 2-23 8-21 9 2 4 12-8 21Zm0 0c15-4 23 2 21 8-2 9-12 4-21-8Zm0 0c4 15-2 23-8 21-9-2-4-12 8-21Zm0 0c-15 4-23-2-21-8 2-9 12-4 21 8Z" fill={signal} stroke="none"/><path d="M120 98v24m-22 0h44"/></g>}
    {type === 'smart_lock' && <g><path d="M91 29h57v93H91z" fill="#fff"/><path d="M101 40h37v69h-37z" fill={light}/><path d="M111 65v-7a9 9 0 0 1 18 0v7"/><rect x="107" y="64" width="26" height="23" rx="4" fill="#fff"/><circle cx="120" cy="74" r="2.5" fill={signal} stroke="none"/><path d="M120 77v4m24 2h8"/></g>}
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
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.4 2.4 0 1 1 4.1 1.7c-1 .9-1.8 1.1-1.8 2.6m0 3h.01"/></>,
  }
  return <svg className="nav-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.devices}</svg>
}
function BatteryIcon() { return <svg className="battery-icon" viewBox="0 0 20 12" aria-hidden="true"><rect x=".7" y="1" width="16" height="10" rx="2.3" fill="none" stroke="currentColor" strokeWidth="1.4"/><path d="M18 4v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><rect x="3" y="3.2" width="10" height="5.6" rx="1" fill="currentColor"/></svg> }

createRoot(document.getElementById('root')!).render(<App />)
