const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000"
const health = await fetch(`${baseURL}/api/health`)
if (!health.ok || (await health.json()).status !== "ok")
  throw new Error("Deesse health route failed")
const home = await fetch(baseURL)
const login = await fetch(`${baseURL}/login`)
if (!home.ok || !login.ok) throw new Error("Frontend home or login route failed")
console.log(JSON.stringify({ health: true, home: true, login: true }))
