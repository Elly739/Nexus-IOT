import React from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

type Device = { device_id: string; device_type?: string; room?: string; status?: string; latest?: Record<string, unknown> | null; state?: Record<string, unknown> | null }
const API = 'http://127.0.0.1:8000'

function App() {
  const [devices, setDevices] = React.useState<Device[]>([])
  const [connected, setConnected] = React.useState(false)
  const [error, setError] = React.useState('')
  const refresh = React.useCallback(async () => {
    try { const response = await fetch(`${API}/api/devices`); if (!response.ok) throw new Error('API unavailable'); setDevices(await response.json()); setError('') }
    catch { setError('Waiting for backend and MQTT devices') }
  }, [])
  React.useEffect(() => {
    refresh()
    const socket = new WebSocket('ws://127.0.0.1:8000/ws')
    socket.onopen = () => setConnected(true)
    socket.onclose = () => setConnected(false)
    socket.onmessage = () => refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => { socket.close(); window.clearInterval(timer) }
  }, [refresh])
  async function command(device: Device, action: string, value: boolean | number) {
    try { const r = await fetch(`${API}/api/devices/${device.device_id}/commands`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, value }) }); if (!r.ok) throw new Error(); }
    catch { setError('Command could not reach the MQTT broker') }
  }
  const rooms = [...new Set(devices.map(d => d.room || 'unassigned'))]
  return <main><header><div><p className="eyebrow">NEXUS · VIRTUAL ENVIRONMENT</p><h1>Home control</h1><p className="sub">Live devices, telemetry and controls</p></div><span className={connected ? 'live' : 'offline'}><i />{connected ? 'LIVE' : 'CONNECTING'}</span></header>
    <section className="summary"><div><small>DEVICES</small><strong>{devices.length}</strong></div><div><small>ONLINE</small><strong>{devices.filter(d => d.status === 'online').length}</strong></div><div><small>ROOMS</small><strong>{rooms.length}</strong></div></section>
    {error && <p className="notice">{error}</p>}
    {rooms.length ? rooms.map(room => <section key={room}><div className="room-title"><h2>{room.replaceAll('_', ' ')}</h2><span>{devices.filter(d => (d.room || 'unassigned') === room).length} devices</span></div><div className="grid">{devices.filter(d => (d.room || 'unassigned') === room).map(d => <DeviceCard key={d.device_id} device={d} onCommand={command} />)}</div></section>) : <div className="empty"><div className="pulse">⌁</div><h2>Waiting for your virtual home</h2><p>Start Mosquitto and the C++ simulator to see live devices here.</p></div>}
  </main>
}

function DeviceCard({ device: d, onCommand }: { device: Device; onCommand: (d: Device, action: string, value: boolean | number) => void }) {
  const t = d.latest || {}
  const actuating = ['smart_light', 'smart_fan', 'smart_lock'].includes(d.device_type || '')
  const on = Boolean(d.state?.power ?? t.power)
  return <article className="device"><div className="device-top"><div className="icon">{d.device_type?.includes('temperature') ? '°' : d.device_type?.includes('humidity') ? '◌' : d.device_type?.includes('motion') ? '⌁' : d.device_type?.includes('lock') ? '⌑' : d.device_type?.includes('fan') ? '✳' : '☼'}</div><span className={d.status === 'online' ? 'tag online' : 'tag'}>{d.status || 'unknown'}</span></div><h3>{(d.device_type || d.device_id).replaceAll('_', ' ')}</h3><p className="id">{d.device_id}</p><div className="reading">{t.temperature_c !== undefined ? <><b>{Number(t.temperature_c).toFixed(1)}°</b><span>Temperature</span></> : t.humidity_pct !== undefined ? <><b>{Number(t.humidity_pct).toFixed(0)}%</b><span>Humidity</span></> : t.motion !== undefined ? <><b>{t.motion ? 'Detected' : 'Clear'}</b><span>Motion</span></> : actuating ? <><b>{on ? 'On' : 'Off'}</b><span>{d.device_type?.includes('lock') ? 'Lock state' : 'Power state'}</span></> : <><b>—</b><span>Waiting for telemetry</span></>}</div><footer><span>Battery {String(t.battery_pct ?? '—')}%</span>{actuating && <button onClick={() => onCommand(d, d.device_type?.includes('lock') ? 'set_locked' : 'set_power', !on)}>{d.device_type?.includes('lock') ? (on ? 'Unlock' : 'Lock') : (on ? 'Turn off' : 'Turn on')}</button>}</footer></article>
}

createRoot(document.getElementById('root')!).render(<App />)
