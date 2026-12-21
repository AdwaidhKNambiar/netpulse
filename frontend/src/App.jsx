import { useEffect, useRef, useState } from 'react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:5000/ws';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('netpulse_token') || '');
  const [monitors, setMonitors] = useState([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const wsRef = useRef(null);

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  async function loadMonitors(activeToken = token) {
    if (!activeToken) return;
    try {
      const res = await axios.get(`${API_URL}/api/monitors`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      setMonitors(res.data.monitors || []);
    } catch (err) {
      setStatusMsg(err.response?.data?.error || err.message || 'Failed to load monitors');
    }
  }

  async function handleDemoLogin() {
    setStatusMsg('');
    try {
      const res = await axios.post(`${API_URL}/api/auth/demo`);
      localStorage.setItem('netpulse_token', res.data.token);
      setToken(res.data.token);
      await loadMonitors(res.data.token);
    } catch (err) {
      setStatusMsg(err.response?.data?.error || err.message || 'Demo login failed');
    }
  }

  async function handleAddMonitor(e) {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setStatusMsg('');
    try {
      await axios.post(
        `${API_URL}/api/monitors`,
        { name: name.trim(), url: url.trim(), interval_seconds: 60 },
        { headers: authHeaders }
      );
      setName('');
      setUrl('');
      await loadMonitors();
    } catch (err) {
      setStatusMsg(err.response?.data?.error || err.message || 'Failed to add monitor');
    }
  }

  async function handleCheckNow(id) {
    setCheckingId(id);
    setStatusMsg('');
    try {
      await axios.post(`${API_URL}/api/monitors/${id}/check`, {}, { headers: authHeaders });
      await loadMonitors();
    } catch (err) {
      setStatusMsg(err.response?.data?.error || err.message || 'Check failed');
    } finally {
      setCheckingId(null);
    }
  }

  async function handleDelete(id) {
    try {
      await axios.delete(`${API_URL}/api/monitors/${id}`, { headers: authHeaders });
      setMonitors((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setStatusMsg(err.response?.data?.error || err.message || 'Delete failed');
    }
  }

  function handleLogout() {
    localStorage.removeItem('netpulse_token');
    setToken('');
    setMonitors([]);
  }

  useEffect(() => {
    if (!token) return;
    loadMonitors(token);

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'monitor_check') {
          setMonitors((prev) =>
            prev.map((m) =>
              m.id === data.monitorId
                ? {
                    ...m,
                    last_status: data.status,
                    last_checked_at: data.checkedAt,
                    last_latency_ms: data.responseTimeMs,
                    ssl_expiry_days: data.sslExpiryDays,
                  }
                : m
            )
          );
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => ws.close();
  }, [token]);

  const upCount = monitors.filter((m) => m.last_status === 'up').length;
  const downCount = monitors.filter((m) => m.last_status === 'down').length;
  const avgUptime = monitors.length
    ? (monitors.reduce((sum, m) => sum + Number(m.uptime_pct ?? 100), 0) / monitors.length).toFixed(2)
    : '100.00';

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <header style={styles.header}>
          <div style={styles.brand}>
            <div style={styles.logoMark}>NP</div>
            <div>
              <h1 style={styles.title}>NetPulse</h1>
              <p style={styles.subtitle}>Real-Time API &amp; Uptime Monitoring</p>
            </div>
          </div>

          <div style={styles.headerRight}>
            <div style={styles.wsBadge}>
              <span
                style={{
                  ...styles.wsDot,
                  background: wsConnected ? '#22c55e' : '#ef4444',
                  animation: wsConnected ? 'pulse 2s infinite' : 'none',
                }}
              />
              {wsConnected ? 'Live Stream' : 'Disconnected'}
            </div>
            {token && (
              <button onClick={handleLogout} style={styles.ghostBtn}>
                Sign Out
              </button>
            )}
          </div>
        </header>

        {statusMsg && <div style={styles.errorBanner}>{statusMsg}</div>}

        {!token ? (
          <div style={styles.loginCard}>
            <div style={styles.loginIcon}>📡</div>
            <h2 style={{ margin: '12px 0 8px', fontSize: 24, color: '#f8fafc' }}>
              Monitor every endpoint in real time
            </h2>
            <p style={{ margin: '0 0 24px', color: '#94a3b8', maxWidth: 440 }}>
              Inspect live uptime, response latency, and TLS health across pre-seeded APIs with WebSocket updates.
            </p>
            <button onClick={handleDemoLogin} style={styles.primaryBtn}>
              Launch Recruiter Demo
            </button>
          </div>
        ) : (
          <>
            {/* Summary Stats */}
            <section style={styles.statsGrid}>
              <div style={styles.statCard}>
                <span style={styles.statLabel}>Total Monitors</span>
                <strong style={styles.statValue}>{monitors.length}</strong>
              </div>
              <div style={styles.statCard}>
                <span style={styles.statLabel}>Operational</span>
                <strong style={{ ...styles.statValue, color: '#4ade80' }}>{upCount}</strong>
              </div>
              <div style={styles.statCard}>
                <span style={styles.statLabel}>Down</span>
                <strong style={{ ...styles.statValue, color: downCount > 0 ? '#f87171' : '#94a3b8' }}>
                  {downCount}
                </strong>
              </div>
              <div style={styles.statCard}>
                <span style={styles.statLabel}>Avg Uptime</span>
                <strong style={{ ...styles.statValue, color: '#38bdf8' }}>{avgUptime}%</strong>
              </div>
            </section>

            {/* Add Monitor Bar */}
            <form onSubmit={handleAddMonitor} style={styles.formBar}>
              <input
                placeholder="Monitor name (e.g. Status API)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ ...styles.input, flex: 1 }}
                required
              />
              <input
                placeholder="https://example.com/health"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                style={{ ...styles.input, flex: 2 }}
                required
              />
              <button type="submit" style={styles.primaryBtn}>
                + Add Monitor
              </button>
            </form>

            {/* Monitors List */}
            <div style={styles.listHeader}>
              <span>Active Endpoints</span>
              <span style={{ fontSize: 12, color: '#64748b' }}>Auto-polling every 60s</span>
            </div>

            {monitors.length === 0 ? (
              <div style={styles.emptyState}>No monitors yet. Add an endpoint above to start tracking.</div>
            ) : (
              <div style={styles.list}>
                {monitors.map((m) => {
                  const isUp = m.last_status === 'up';
                  const isDown = m.last_status === 'down';
                  return (
                    <div key={m.id} style={styles.card}>
                      <div style={{ minWidth: 0 }}>
                        <div style={styles.cardTitleRow}>
                          <span
                            style={{
                              ...styles.statusIndicator,
                              background: isUp ? '#22c55e' : isDown ? '#ef4444' : '#64748b',
                            }}
                          />
                          <strong style={styles.monitorName}>{m.name}</strong>
                          <span
                            style={{
                              ...styles.statusPill,
                              background: isUp
                                ? 'rgba(34, 197, 94, 0.14)'
                                : isDown
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'rgba(148, 163, 184, 0.14)',
                              color: isUp ? '#4ade80' : isDown ? '#f87171' : '#cbd5e1',
                              borderColor: isUp
                                ? 'rgba(34, 197, 94, 0.35)'
                                : isDown
                                ? 'rgba(239, 68, 68, 0.35)'
                                : 'rgba(148, 163, 184, 0.3)',
                            }}
                          >
                            {isUp ? 'OPERATIONAL' : isDown ? 'DOWN' : 'PENDING'}
                          </span>
                        </div>

                        <a
                          href={m.url}
                          target="_blank"
                          rel="noreferrer"
                          style={styles.monitorUrl}
                        >
                          {m.url}
                        </a>

                        <div style={styles.metaRow}>
                          <span>Uptime: <strong style={{ color: '#e2e8f0' }}>{m.uptime_pct ?? 100}%</strong></span>
                          {m.last_latency_ms != null && (
                            <span>Latency: <strong style={{ color: '#38bdf8' }}>{m.last_latency_ms} ms</strong></span>
                          )}
                          {m.ssl_expiry_days != null && (
                            <span>SSL: <strong style={{ color: '#e2e8f0' }}>{m.ssl_expiry_days}d</strong></span>
                          )}
                          {m.last_checked_at && (
                            <span>
                              Checked: {new Date(m.last_checked_at).toLocaleTimeString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={styles.actions}>
                        <button
                          onClick={() => handleCheckNow(m.id)}
                          disabled={checkingId === m.id}
                          style={styles.secondaryBtn}
                        >
                          {checkingId === m.id ? 'Checking...' : 'Check Now'}
                        </button>
                        <button onClick={() => handleDelete(m.id)} style={styles.deleteBtn}>
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    background: 'radial-gradient(circle at top, #131c31 0%, #0b0f19 55%)',
    padding: '32px 20px 64px',
  },
  container: {
    maxWidth: 980,
    margin: '0 auto',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 28,
    paddingBottom: 20,
    borderBottom: '1px solid #1e293b',
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
  },
  logoMark: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 800,
    fontSize: 16,
    letterSpacing: '0.04em',
  },
  title: {
    margin: 0,
    fontSize: 26,
    fontWeight: 700,
    color: '#f8fafc',
    letterSpacing: '-0.02em',
  },
  subtitle: {
    margin: '2px 0 0',
    fontSize: 13,
    color: '#94a3b8',
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  wsBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '7px 12px',
    borderRadius: 999,
    background: '#111827',
    border: '1px solid #1e293b',
    fontSize: 12,
    fontWeight: 600,
    color: '#cbd5e1',
  },
  wsDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
  },
  errorBanner: {
    padding: '12px 16px',
    marginBottom: 20,
    borderRadius: 10,
    background: 'rgba(239, 68, 68, 0.14)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    color: '#fca5a5',
    fontSize: 14,
  },
  loginCard: {
    marginTop: 48,
    padding: '56px 24px',
    background: '#111827',
    border: '1px solid #1e293b',
    borderRadius: 16,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
  },
  loginIcon: {
    fontSize: 36,
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 14,
    marginBottom: 24,
  },
  statCard: {
    background: '#111827',
    border: '1px solid #1e293b',
    borderRadius: 12,
    padding: '16px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  statLabel: {
    fontSize: 12,
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  statValue: {
    fontSize: 28,
    fontWeight: 700,
    color: '#f8fafc',
  },
  formBar: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
    padding: 14,
    background: '#111827',
    border: '1px solid #1e293b',
    borderRadius: 12,
    marginBottom: 24,
  },
  input: {
    minWidth: 200,
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: '#0b0f19',
    color: '#f8fafc',
    fontSize: 14,
    outline: 'none',
  },
  primaryBtn: {
    padding: '10px 20px',
    borderRadius: 8,
    border: 'none',
    background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  secondaryBtn: {
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: '#1e293b',
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
  },
  ghostBtn: {
    padding: '7px 14px',
    borderRadius: 8,
    border: '1px solid #334155',
    background: 'transparent',
    color: '#cbd5e1',
    fontSize: 13,
    cursor: 'pointer',
  },
  deleteBtn: {
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid rgba(239, 68, 68, 0.35)',
    background: 'rgba(239, 68, 68, 0.1)',
    color: '#fca5a5',
    fontSize: 13,
    cursor: 'pointer',
  },
  listHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 14,
    fontWeight: 600,
    color: '#cbd5e1',
    marginBottom: 12,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  card: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
    padding: '18px 20px',
    background: '#111827',
    border: '1px solid #1e293b',
    borderRadius: 12,
  },
  cardTitleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  statusIndicator: {
    width: 10,
    height: 10,
    borderRadius: '50%',
  },
  monitorName: {
    fontSize: 16,
    color: '#f8fafc',
  },
  statusPill: {
    padding: '3px 9px',
    borderRadius: 999,
    border: '1px solid transparent',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.04em',
  },
  monitorUrl: {
    display: 'inline-block',
    fontSize: 13,
    color: '#60a5fa',
    textDecoration: 'none',
    marginBottom: 8,
    wordBreak: 'break-all',
  },
  metaRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
    fontSize: 12,
    color: '#94a3b8',
  },
  actions: {
    display: 'flex',
    gap: 8,
  },
  emptyState: {
    padding: 40,
    textAlign: 'center',
    background: '#111827',
    border: '1px dashed #334155',
    borderRadius: 12,
    color: '#94a3b8',
  },
};
