'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Profile = {
  id: string
  name: string
  city: string
  diet: string
  allergens: string[]
  budget: number
}
const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune']
const ALLERGENS = [
  'dairy',
  'gluten',
  'soy',
  'peanut',
  'tree_nut',
  'egg',
  'shellfish',
]
const ORDER_STAGES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const
const SUGGESTIONS = [
  'order something spicy under 300 that arrives in 30 minutes',
  'get me a light lunch',
  'chicken biryani for two',
  'kuch meetha dessert under 150',
  'something nice',
]

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string | null) => {
    try {
      v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v)
    } catch {}
  },
}

async function api(path: string, token: string | null, init?: RequestInit) {
  const r = await fetch(path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok)
    throw new Error(data?.error?.message ?? `Request failed (${r.status})`)
  return data
}

function renderInlineBold(text: string): React.ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((chunk, i) =>
      chunk.startsWith('**') && chunk.endsWith('**') ? (
        <strong key={i}>{chunk.slice(2, -2)}</strong>
      ) : (
        <React.Fragment key={i}>{chunk}</React.Fragment>
      ),
    )
}

export default function Page() {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const t = store.get('twiggy_token')
    if (!t) return setReady(true)
    api('/api/profile', t)
      .then((u) => {
        setToken(t)
        setUser(u)
      })
      .catch(() => store.set('twiggy_token', null))
      .finally(() => setReady(true))
  }, [])

  if (!ready) return null
  if (!token || !user)
    return (
      <Auth
        onDone={(t, u) => {
          store.set('twiggy_token', t)
          setToken(t)
          setUser(u)
        }}
      />
    )
  return (
    <Chat
      token={token}
      user={user}
      onLogout={() => {
        store.set('twiggy_token', null)
        setToken(null)
        setUser(null)
      }}
    />
  )
}

function Auth({ onDone }: { onDone: (t: string, u: Profile) => void }) {
  const [mode, setMode] = useState<'guest' | 'login' | 'signup'>('guest')
  const [f, setF] = useState({
    email: '',
    password: '',
    name: '',
    city: 'Bengaluru',
    diet: 'veg',
    budget: 1000,
    allergens: [] as string[],
  })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      const profile = {
        name: f.name || undefined,
        city: f.city,
        diet: f.diet,
        budget: Number(f.budget),
        allergens: f.allergens,
      }
      const r =
        mode === 'login'
          ? await api('/api/auth/login', null, {
              method: 'POST',
              body: JSON.stringify({ email: f.email, password: f.password }),
            })
          : mode === 'signup'
            ? await api('/api/auth/signup', null, {
                method: 'POST',
                body: JSON.stringify({
                  email: f.email,
                  password: f.password,
                  ...profile,
                }),
              })
            : await api('/api/eval/token', null, {
                method: 'POST',
                body: JSON.stringify(profile),
              })
      onDone(r.token, r.user)
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-split">
      <section className="auth-visual">
        <div>
          <div className="eyebrow">MCP · COMMERCE · GUARDRAILS</div>
          <h1 className="hero-title" style={{ marginTop: 8 }}>
            Order with <span className="grad">AI clarity.</span>
          </h1>
          <div className="muted">
            Every cart, allergen check, and order confirmation runs through
            code-enforced tools.
          </div>
        </div>

        <div className="visual-art-box">
          <svg
            viewBox="0 0 640 360"
            role="img"
            aria-label="Twiggy Genie culinary AI illustration"
          >
            <defs>
              <linearGradient id="skyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e0f2fe" />
                <stop offset="55%" stopColor="#f8fbff" />
                <stop offset="100%" stopColor="#bae6fd" />
              </linearGradient>
              <linearGradient id="ctaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#0369a1" />
              </linearGradient>
            </defs>
            <rect width="640" height="360" fill="url(#skyGrad)" />
            <circle cx="515" cy="86" r="68" fill="#7dd3fc" opacity="0.35" />
            <circle cx="118" cy="300" r="90" fill="#38bdf8" opacity="0.18" />
            <rect
              x="64"
              y="62"
              width="330"
              height="236"
              rx="26"
              fill="#ffffff"
              stroke="#bae6fd"
              strokeWidth="2"
            />
            <circle
              cx="110"
              cy="108"
              r="14"
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth="2"
            />
            <rect
              x="136"
              y="98"
              width="140"
              height="10"
              rx="5"
              fill="#0f172a"
              opacity="0.82"
            />
            <rect
              x="136"
              y="114"
              width="90"
              height="8"
              rx="4"
              fill="#64748b"
              opacity="0.55"
            />
            <rect
              x="92"
              y="148"
              width="274"
              height="54"
              rx="14"
              fill="#f0f9ff"
              stroke="#bae6fd"
            />
            <text x="110" y="172" fill="#0369a1" fontSize="12" fontWeight="700">
              GUARDRAIL VERIFIED
            </text>
            <text x="110" y="191" fill="#0f172a" fontSize="13">
              Veg · No Peanuts · ETA 24m
            </text>
            <rect
              x="92"
              y="218"
              width="160"
              height="44"
              rx="22"
              fill="url(#ctaGrad)"
            />
            <text x="122" y="245" fill="#ffffff" fontSize="13" fontWeight="700">
              Preview → Yes
            </text>
            <rect
              x="424"
              y="106"
              width="154"
              height="192"
              rx="24"
              fill="#0f172a"
            />
            <rect
              x="438"
              y="124"
              width="126"
              height="132"
              rx="16"
              fill="#e0f2fe"
            />
            <circle cx="501" cy="190" r="34" fill="#ffffff" />
            <text x="485" y="198" fill="#0284c7" fontSize="22" fontWeight="800">
              MCP
            </text>
            <text x="454" y="282" fill="#f8fafc" fontSize="12" fontWeight="700">
              1-Time Token
            </text>
          </svg>
        </div>

        <div className="visual-stats">
          <div className="stat-tile">
            <b>120+ Kitchens</b>
            <span>Filtered by diet &amp; ETA</span>
          </div>
          <div className="stat-tile">
            <b>₹2,000 Gate</b>
            <span>Double-confirm high carts</span>
          </div>
          <div className="stat-tile">
            <b>/mcp Stream</b>
            <span>Per-user bearer auth</span>
          </div>
        </div>
      </section>

      <div className="auth-right">
        <nav className="auth-nav-right">
          {(['guest', 'signup', 'login'] as const).map((m) => (
            <button
              key={m}
              className={`pill-btn ${mode === m ? '' : 'ghost'}`}
              onClick={() => setMode(m)}
            >
              {m === 'guest' ? 'Guest' : m === 'signup' ? 'Sign up' : 'Log in'}
            </button>
          ))}
        </nav>

        <div className="auth-panel">
          <div className="brand" style={{ fontSize: 22 }}>
            <span className="brand-orb" /> twiggy genie
          </div>
          <div className="muted">
            Set your profile once to start chatting with Genie.
          </div>

          {mode !== 'guest' && (
            <>
              <label>
                Email
                <input
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={f.password}
                  onChange={(e) => setF({ ...f, password: e.target.value })}
                />
              </label>
            </>
          )}
          {mode !== 'login' && (
            <>
              <label>
                Name
                <input
                  value={f.name}
                  onChange={(e) => setF({ ...f, name: e.target.value })}
                />
              </label>
              <label>
                City
                <select
                  value={f.city}
                  onChange={(e) => setF({ ...f, city: e.target.value })}
                >
                  {CITIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Diet
                <select
                  value={f.diet}
                  onChange={(e) => setF({ ...f, diet: e.target.value })}
                >
                  {['veg', 'eggetarian', 'jain', 'nonveg'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Budget per order (₹)
                <input
                  type="number"
                  value={f.budget}
                  onChange={(e) =>
                    setF({ ...f, budget: Number(e.target.value) })
                  }
                />
              </label>
              <div className="muted">Allergens</div>
              <div className="checks">
                {ALLERGENS.map((a) => (
                  <label key={a}>
                    <input
                      type="checkbox"
                      checked={f.allergens.includes(a)}
                      onChange={(e) =>
                        setF({
                          ...f,
                          allergens: e.target.checked
                            ? [...f.allergens, a]
                            : f.allergens.filter((x) => x !== a),
                        })
                      }
                    />
                    {a}
                  </label>
                ))}
              </div>
            </>
          )}
          {err && <div className="err">{err}</div>}
          <button className="btn sky" disabled={busy} onClick={submit}>
            {busy ? (
              <>
                <span className="spinner white" /> Connecting…
              </>
            ) : mode === 'login' ? (
              'Log in'
            ) : (
              'Enter studio →'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

function Chat({
  token,
  user,
  onLogout,
}: {
  token: string
  user: Profile
  onLogout: () => void
}) {
  const tokenRef = useRef(token)
  tokenRef.current = token
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
        headers: () => ({ authorization: `Bearer ${tokenRef.current}` }),
      }),
    [],
  )
  const { messages, sendMessage, status, error, stop } = useChat({ transport })
  const [input, setInput] = useState('')
  const [cart, setCart] = useState<any>(null)
  const heroRef = useRef<HTMLElement>(null)
  const tiltRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const refreshCart = useCallback(
    () =>
      api('/api/cart', token)
        .then(setCart)
        .catch(() => {}),
    [token],
  )
  useEffect(() => {
    if (status === 'ready') refreshCart()
  }, [status, refreshCart])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, status])

  const send = useCallback(
    (text: string) => {
      if (text.trim() && status === 'ready') {
        sendMessage({ text })
        setInput('')
      }
    },
    [sendMessage, status],
  )

  const onHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = heroRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
    el.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`)
  }

  const onTiltMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = tiltRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--mx', `${(px + 0.5) * 100}%`)
    el.style.setProperty('--my', `${(py + 0.5) * 100}%`)
    el.style.setProperty('--rx', `${(-py * 8).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(px * 10).toFixed(2)}deg`)
  }

  const onTiltLeave = () => {
    const el = tiltRef.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }

  const hasPreview = useMemo(
    () =>
      messages.some((m) =>
        m.parts?.some(
          (p: any) =>
            p.type === 'tool-preview_order' && p.output?.confirmation_id,
        ),
      ),
    [messages],
  )

  return (
    <>
      <div className="nav-wrap">
        <nav className="nav-pill">
          <div className="brand">
            <span className="brand-orb" /> twiggy genie
          </div>
          <div className="nav-right">
            <span className="chip-pill">{user.name || 'Guest'}</span>
            <span className="chip-pill">{user.city}</span>
            <span className="chip-pill">{user.diet}</span>
            {user.allergens.length > 0 && (
              <span className="chip-pill">no {user.allergens.join(', ')}</span>
            )}
            <span className="chip-pill">₹{user.budget}</span>
            <button className="pill-btn ghost" onClick={onLogout}>
              Log out
            </button>
          </div>
        </nav>
      </div>

      <main className="stage">
        <section ref={heroRef} className="hero-sky" onMouseMove={onHeroMove}>
          <div>
            <div className="eyebrow">MCP · COMMERCE · CODE GUARDRAILS</div>
            <h1 className="hero-title">
              Meals, carts &amp; <span className="grad">the AI behind it.</span>
            </h1>
            <div className="muted">
              Streaming chat over Streamable HTTP MCP with confirmation-gated
              orders.
            </div>
            <div className="hero-actions">
              <button
                className="pill-btn"
                onClick={() =>
                  send(
                    'order something spicy under 300 that arrives in 30 minutes',
                  )
                }
              >
                Try spicy under ₹300 →
              </button>
              <button
                className="pill-btn ghost"
                onClick={() => send('get me a light lunch')}
              >
                Light lunch
              </button>
            </div>
          </div>

          <div
            ref={tiltRef}
            className="tilt-card"
            onMouseMove={onTiltMove}
            onMouseLeave={onTiltLeave}
          >
            <div className="tilt-top">
              <span className="tilt-tag">Live Guardrails</span>
              <span className="chip-pill">10m TTL</span>
            </div>

            <div className="gate-metrics">
              <div className="gate-chip">
                <b>Diet &amp; Allergens</b>
                <small>Blocked in tool layer</small>
              </div>
              <div className="gate-chip">
                <b>₹2,000 Rule</b>
                <small>Double confirmation</small>
              </div>
              <div className="gate-chip">
                <b>Single-Use ID</b>
                <small>DB-locked checkout</small>
              </div>
              <div className="gate-chip">
                <b>{user.city}</b>
                <small>Active city scope</small>
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                Confirmation Gate
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Preview → Yes → Order ID
              </div>
            </div>
          </div>
        </section>

        <div className="layout">
          <section className="panel chat">
            <div className="chat-head">
              <span className="status-live">MCP Stream Active</span>
              <span className="muted">Preview → Confirm → Track</span>
            </div>

            <div className="msgs">
              {messages.length === 0 && (
                <div className="msg assistant">
                  Hey {user.name || 'there'} — tell me what you want to eat in{' '}
                  <strong>{user.city}</strong>. I&apos;ll respect{' '}
                  <strong>{user.diet}</strong> and ask before ordering.
                </div>
              )}
              {messages.map((m) => {
                // Only the LAST search result in a message is shown as dish cards.
                let lastGrid = -1
                m.parts.forEach((p: any, i: number) => {
                  if (
                    typeof p.type === 'string' &&
                    p.type.startsWith('tool-') &&
                    Array.isArray(p.output?.dishes) &&
                    p.output.dishes.length > 0
                  )
                    lastGrid = i
                })
                return m.parts.map((p: any, i: number) => (
                  <Part
                    key={`${m.id}-${i}`}
                    role={m.role}
                    part={p}
                    token={token}
                    showGrid={i === lastGrid}
                    onQuickSend={send}
                    onCartChange={refreshCart}
                  />
                ))
              })}
              {(status === 'submitted' || status === 'streaming') && (
                <div className="thinking-bubble">
                  <span className="spinner" />
                  <span>
                    {status === 'submitted'
                      ? 'Genie is thinking…'
                      : 'Processing your order…'}
                  </span>
                  <span className="dots">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              )}
              {error && <div className="err">{error.message}</div>}
              <div ref={endRef} />
            </div>

            {messages.length === 0 && (
              <div className="chips">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}

            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Order a veg thali under 300…"
              />
              {status === 'streaming' || status === 'submitted' ? (
                <button
                  className="btn sky"
                  type="button"
                  onClick={() => stop()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span className="spinner white" /> Stop
                </button>
              ) : (
                <button
                  className="btn sky"
                  disabled={status !== 'ready' || !input.trim()}
                >
                  Send →
                </button>
              )}
            </form>
          </section>

          <aside className="panel cartcol">
            <div className="eyebrow">LIVE BAG</div>
            <h3>Your cart</h3>
            {!cart || !cart.items?.length ? (
              <div className="muted">Empty — ask Genie to add dishes.</div>
            ) : (
              <>
                <div className="muted">
                  <strong>{cart.restaurant?.name}</strong> · ETA ~
                  {cart.eta_minutes} min
                </div>
                {cart.items.map((i: any) => (
                  <div className="line" key={i.dish_id}>
                    <span>
                      {i.quantity} × {i.name}
                    </span>
                    <strong>₹{i.line_total}</strong>
                  </div>
                ))}
                <div
                  className="line"
                  style={{ borderBottom: 0, paddingTop: 10 }}
                >
                  <strong>Total</strong>
                  <strong>₹{cart.total}</strong>
                </div>
                {hasPreview && (
                  <button
                    className="btn sky"
                    onClick={() => send('yes')}
                    disabled={status !== 'ready'}
                  >
                    Confirm &amp; place order →
                  </button>
                )}
              </>
            )}
          </aside>
        </div>
      </main>
    </>
  )
}

function Part({
  role,
  part,
  token,
  showGrid,
  onQuickSend,
  onCartChange,
}: {
  role: string
  part: any
  token: string
  showGrid: boolean
  onQuickSend: (t: string) => void
  onCartChange: () => void
}) {
  if (part.type === 'text')
    return part.text ? (
      <div className={`msg ${role}`}>{renderInlineBold(part.text)}</div>
    ) : null
  if (typeof part.type === 'string' && part.type.startsWith('tool-')) {
    const name = part.type.slice(5)
    const out = part.output
    const failed = part.state === 'output-error' || out?.error
    if (name === 'preview_order' && out?.confirmation_id)
      return <PreviewCard p={out} onConfirm={() => onQuickSend('yes')} />
    if (name === 'place_order' && out?.order_id)
      return (
        <OrderCard
          id={out.order_id}
          first={out}
          token={token}
          onSync={onCartChange}
        />
      )
    if (showGrid && Array.isArray(out?.dishes) && out.dishes.length > 0) {
      return (
        <div className="dish-grid">
          {out.dishes.slice(0, 6).map((d: any) => (
            <div className="dish-card" key={d.id ?? d.dish_id ?? d.name}>
              <div>
                <div style={{ fontWeight: 700 }}>{d.name}</div>
                <div className="dish-meta" style={{ marginTop: 5 }}>
                  {d.rating && (
                    <span className="rating-badge">★ {d.rating}</span>
                  )}
                  {d.veg_type && (
                    <span className="diet-badge">{d.veg_type}</span>
                  )}
                  {d.eta_minutes && <span>~{d.eta_minutes}m</span>}
                </div>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <strong>₹{d.price}</strong>
                <button
                  className="btn ghost"
                  style={{ padding: '5px 11px', fontSize: 12 }}
                  onClick={() => onQuickSend(`add ${d.name} to my cart`)}
                >
                  + Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )
    }
    return (
      <details className="tool">
        <summary
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          🔧 {name}{' '}
          {part.state === 'output-available' ? (
            <span className={failed ? 'err' : 'ok'}>
              {failed ? `✗ ${out?.error?.code ?? 'ERR'}` : '✓'}
            </span>
          ) : (
            <span className="spinner" style={{ width: 12, height: 12 }} />
          )}
        </summary>
        <pre>
          {JSON.stringify(
            { input: part.input, output: out ?? part.errorText },
            null,
            1,
          )}
        </pre>
      </details>
    )
  }
  return null
}

function PreviewCard({ p, onConfirm }: { p: any; onConfirm: () => void }) {
  return (
    <div className="preview">
      <div className="eyebrow">CONFIRMATION GATE</div>
      <h4>Order preview · {p.restaurant?.name}</h4>
      {p.items?.map((i: any) => (
        <div className="row" key={i.dish_id}>
          <span>
            {i.quantity} × {i.name}
          </span>
          <span>₹{i.line_total}</span>
        </div>
      ))}
      <div className="row total">
        <span>Total</span>
        <span>₹{p.total}</span>
      </div>
      <div className="muted">
        ETA ~{p.eta_minutes} min · to {p.delivery_address}
      </div>
      {p.warnings?.includes('HIGH_VALUE') && (
        <div className="warn">
          ⚠ High-value order (above ₹2,000): confirm twice.
        </div>
      )}
      {p.warnings?.includes('OVER_BUDGET') && (
        <div className="warn">⚠ Above your budget.</div>
      )}
      <div
        style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}
      >
        <button className="btn sky" onClick={onConfirm}>
          Yes, place order →
        </button>
        <span className="muted">or reply “yes”</span>
      </div>
    </div>
  )
}

function OrderCard({
  id,
  first,
  token,
  onSync,
}: {
  id: string
  first: any
  token: string
  onSync: () => void
}) {
  const [o, setO] = useState<any>(first)
  const stageIdx = Math.max(0, ORDER_STAGES.indexOf(o?.status))

  useEffect(() => {
    let live = true
    const tick = () =>
      api(`/api/orders/${id}`, token)
        .then((x) => {
          if (live) {
            setO(x)
            onSync()
          }
        })
        .catch(() => {})
    const h = setInterval(tick, 4000)
    return () => {
      live = false
      clearInterval(h)
    }
  }, [id, token, onSync])

  const adv = () =>
    api(`/api/orders/${id}/advance`, token, {
      method: 'POST',
      body: JSON.stringify({ minutes: 10 }),
    })
      .then((x) => {
        setO(x)
        onSync()
      })
      .catch(() => {})

  return (
    <div
      className="preview"
      style={{ borderColor: 'rgba(15, 118, 110, 0.35)' }}
    >
      <h4>Order {o.order_id}</h4>
      <span className="status">{o.status}</span>{' '}
      <span className="muted">
        ₹{o.total} · ~{o.minutes_remaining} min left
      </span>
      <div className="stepper">
        {ORDER_STAGES.map((s, idx) => (
          <div
            key={s}
            className={`step ${idx <= stageIdx ? 'done' : ''}`}
            title={s}
          />
        ))}
      </div>
      <div className="step-labels">
        <span>Placed</span>
        <span>Prep</span>
        <span>On way</span>
        <span>Done</span>
      </div>
      <div style={{ marginTop: 8 }}>
        <button
          className="btn ghost"
          onClick={adv}
          disabled={o.status === 'DELIVERED' || o.status === 'CANCELLED'}
        >
          Simulate +10 min
        </button>
      </div>
    </div>
  )
}
