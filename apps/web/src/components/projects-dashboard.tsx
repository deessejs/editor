"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"

type Project = { id: string; name: string; revision: number; updatedAt: string }

export function ProjectsDashboard() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/projects")
      const data = (await response.json()) as { projects?: Project[]; message?: string }
      if (!response.ok || !data.projects)
        throw new Error(data.message ?? "Projects could not be loaded.")
      setProjects(data.projects)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Projects could not be loaded.")
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])
  function open(id: string) {
    localStorage.setItem("deesse-editor-open-project", id)
    window.location.assign("/")
  }
  async function remove(project: Project) {
    if (!window.confirm(`Permanently delete ${project.name}?`)) return
    const response = await fetch(`/api/projects/${project.id}`, { method: "DELETE" })
    if (!response.ok) {
      setError("Project could not be deleted. Try again.")
      return
    }
    setProjects((current) => current.filter((item) => item.id !== project.id))
  }
  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <Link className="brand" href="/">
          <span className="brand-mark">D</span>
          <span>
            Deesse<span className="brand-light"> Editor</span>
          </span>
        </Link>
        <Link className="quiet-button" href="/">
          Open editor
        </Link>
      </header>
      <section className="dashboard-content">
        <div className="dashboard-title">
          <div>
            <p className="dashboard-eyebrow">WORKSPACE</p>
            <h1>Your projects</h1>
            <p>Saved projects belong to your account and are private to you.</p>
          </div>
          <Link className="new-project-button dashboard-new" href="/">
            ＋ &nbsp; New project
          </Link>
        </div>
        <div className="dashboard-count">{projects.length} of 3 projects</div>
        {error && (
          <p className="dashboard-error" role="alert">
            {error}
            <button onClick={() => void load()}>Retry</button>
          </p>
        )}
        {loading ? (
          <div className="dashboard-skeleton" aria-label="Loading projects">
            Loading projects…
          </div>
        ) : projects.length ? (
          <div className="dashboard-grid">
            {projects.map((project) => (
              <article className="dashboard-card" key={project.id}>
                <div className="card-icon">⌘</div>
                <h2>{project.name}</h2>
                <p>Updated {new Date(project.updatedAt).toLocaleString()}</p>
                <div className="card-footer">
                  <span>Revision {project.revision}</span>
                  <div>
                    <button onClick={() => open(project.id)}>Open</button>
                    <button className="delete-project" onClick={() => void remove(project)}>
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="dashboard-empty">
            <div className="empty-icon">▤</div>
            <h2>No saved projects yet</h2>
            <p>
              Your saved work will appear here. Start in the editor and select Save when you’re
              ready.
            </p>
            <Link className="save-button" href="/">
              Open editor
            </Link>
          </div>
        )}
      </section>
    </main>
  )
}
