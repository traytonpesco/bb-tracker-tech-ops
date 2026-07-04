import { useState } from 'react'

const AUTH_KEY = 'bbct.auth.v1'
// Hard-coded shared access code. Anyone with this code can use the tracker.
const ACCESS_CODE = '2345'

// Lightweight access gate. Once the correct code is entered the browser is
// remembered (localStorage), so a refresh does not prompt again.
export default function Gate({ children }) {
  const [authed, setAuthed] = useState(() => {
    try {
      return localStorage.getItem(AUTH_KEY) === 'ok'
    } catch {
      return false
    }
  })
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)

  if (authed) return children

  const submit = (e) => {
    e.preventDefault()
    if (value.trim() === ACCESS_CODE) {
      try {
        localStorage.setItem(AUTH_KEY, 'ok')
      } catch {
        // If storage is unavailable the session still unlocks for this load.
      }
      setAuthed(true)
    } else {
      setError(true)
      setValue('')
    }
  }

  return (
    <div
      className="relative flex h-screen items-center justify-center overflow-hidden bg-slate-950 p-6"
      style={{ fontFamily: '"DM Sans", sans-serif' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[150vw] w-[150vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(24,62,246,0.35) 0%, rgba(24,62,246,0.18) 30%, rgba(24,62,246,0.06) 55%, rgba(24,62,246,0) 75%)'
        }}
      />
      <form
        className="relative flex w-full max-w-[340px] flex-col gap-3.5 rounded-3xl border border-slate-800 bg-slate-950/80 p-8 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-300"
        onSubmit={submit}
      >
        <div className="text-lg font-semibold tracking-tight text-slate-100">
          bright.blue <span className="font-normal text-slate-400">Connect</span>
        </div>
        <div className="-mt-1.5 text-[13px] text-slate-400">Enter the access code to continue.</div>
        <input
          className={
            'rounded-xl border bg-slate-900 px-3.5 py-3 text-[15px] tracking-[0.3em] text-slate-100 outline-none transition-colors placeholder:tracking-normal placeholder:text-slate-500 ' +
            (error ? 'border-red-500' : 'border-slate-700 focus:border-primary')
          }
          type="password"
          inputMode="numeric"
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(false)
          }}
          placeholder="Access code"
          aria-label="Access code"
        />
        {error && <div className="-mt-1.5 text-xs text-red-400">Incorrect code. Please try again.</div>}
        <button
          className="rounded-xl bg-primary px-3.5 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          type="submit"
        >
          Unlock
        </button>
      </form>
    </div>
  )
}
