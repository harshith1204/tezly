(() => {
  const q = id => document.getElementById(id)
  let step = 'email'
  const raw = new URLSearchParams(location.search).get('next') || '/workspace'
  const next = raw.startsWith('/') && !raw.startsWith('//') && ![...raw].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 92 || c.charCodeAt(0) === 127) ? raw : '/workspace'
  const done = () => location.replace(next)
  const say = message => { q('msg').textContent = message }
  fetch('/api/auth/session', { cache: 'no-store' }).then(r => r.json()).then(session => { if (session?.user) done() }).catch(() => {})
  q('back').onclick = () => {
    step = 'email'
    q('emailrow').hidden = false
    q('coderow').hidden = true
    q('code').required = false
    q('back').hidden = true
    q('submit').textContent = 'Continue ↗'
    say('')
  }
  q('form').onsubmit = async event => {
    event.preventDefault()
    q('submit').disabled = true
    say('')
    try {
      const email = q('email').value.trim()
      if (step === 'email') {
        const response = await fetch('/api/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw Error(data.error || 'Unable to start sign-in.')
        step = 'code'
        q('emailrow').hidden = true
        q('coderow').hidden = false
        q('code').required = true
        q('back').hidden = false
        q('submit').textContent = 'Sign in ↗'
        say(data.code ? 'Your sign-in code is ' + data.code + '.' : 'Enter the code for your invited email.')
        q('code').focus()
      } else {
        const response = await fetch('/api/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: q('code').value.trim() }) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.user) throw Error(data.error || 'Sign-in unsuccessful')
        done()
      }
    } catch (error) {
      say(error.message || 'Please try again.')
    } finally {
      q('submit').disabled = false
    }
  }
})()
