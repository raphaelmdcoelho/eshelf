import { useEffect, useState } from 'react'

const LOGIN = '/api/auth/login'

// shortcut: one wrapper around fetch sends any signed-out answer (an expired session) to sign-in, so the screens that call
// fetch directly need no handling of their own; replace with a shared api helper if the screens ever get one.
const realFetch = window.fetch.bind(window)
window.fetch = async (...args) => {
  const res = await realFetch(...args)
  if (res.status === 401 && !String(args[0]).startsWith('/api/auth/')) window.location.href = LOGIN
  return res
}

/** Renders its children (a function of the signed-in person) only once there is a session; otherwise goes to sign-in. */
export default function Gate({ children }) {
  const [user, setUser] = useState()
  useEffect(() => {
    realFetch('/api/auth/me').then((res) => (res.ok ? res.json().then(setUser) : (window.location.href = LOGIN)))
  }, [])
  return user ? children(user) : null
}
