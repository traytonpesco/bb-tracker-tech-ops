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
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <div className="gate-brand">Bright.Blue Connect</div>
        <div className="gate-sub">Enter the access code to continue.</div>
        <input
          className={`gate-input${error ? ' gate-input-error' : ''}`}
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
        {error && <div className="gate-error">Incorrect code. Please try again.</div>}
        <button className="gate-btn" type="submit">Unlock</button>
      </form>
    </div>
  )
}
