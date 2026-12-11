"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { AccountMenu } from "@/components/account-menu"
import { EditorCode } from "@/components/editor-code"

type Entry = { path: string; kind: "file" | "directory"; content?: string }
type Project = { id: string; name: string; revision: number; updatedAt: string }
const draftKey = "deesse-editor-draft-v1"
const initialEntries: Entry[] = [
  { path: "src", kind: "directory" },
  { path: "src/main.js", kind: "file", content: 'console.log("Hello, world!")\n' },
  {
    path: "README.md",
    kind: "file",
    content: "# My project\n\nEdit your code, then save it to your account.\n",
  },
]

function safePath(value: string) {
  if (value.includes("\\")) return false
  const parts = value.trim().split("/")
  return parts.length > 0 && parts.every((part) => part && part !== "." && part !== "..")
}

export function EditorWorkspace({ authenticated }: { authenticated: boolean }) {
  const router = useRouter()
  const [entries, setEntries] = useState<Entry[]>(initialEntries)
  const [activePath, setActivePath] = useState("src/main.js")
  const [project, setProject] = useState<Project | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [treeOpen, setTreeOpen] = useState(true)
  const [hydrated, setHydrated] = useState(false)
  const [collapsedDirectories, setCollapsedDirectories] = useState<string[]>([])
  const [showProjects, setShowProjects] = useState(false)
  const [projectName, setProjectName] = useState("Untitled project")
  const [runOutput, setRunOutput] = useState(
    "Run is disabled until a protected preview runner is configured.",
  )
  const [runEnabled, setRunEnabled] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(draftKey)
        if (saved) {
          const draft = JSON.parse(saved) as {
            entries?: Entry[]
            activePath?: string
            name?: string
          }
          if (Array.isArray(draft.entries)) setEntries(draft.entries)
          if (draft.activePath) setActivePath(draft.activePath)
          if (typeof draft.name === "string" && draft.name.trim()) setProjectName(draft.name)
        }
      } catch {
        setNotice("The local draft could not be restored. Your starter files are still available.")
      } finally {
        setHydrated(true)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!authenticated || !hydrated) return
    const id = localStorage.getItem("deesse-editor-open-project")
    if (!id) return
    localStorage.removeItem("deesse-editor-open-project")
    fetch(`/api/projects/${id}`)
      .then(async (response) => {
        const data = (await response.json()) as { project: Project; entries: Entry[] }
        if (!response.ok) throw new Error("Project could not be opened.")
        setProject(data.project)
        setProjectName(data.project.name)
        setEntries(data.entries)
        setActivePath(data.entries.find((entry) => entry.kind === "file")?.path ?? "")
        setNotice(`Saved revision ${data.project.revision}`)
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Project could not be opened."),
      )
      .finally(() => setBusy(false))
  }, [authenticated, hydrated])

  useEffect(() => {
    if (hydrated && !project)
      localStorage.setItem(draftKey, JSON.stringify({ entries, activePath, name: projectName }))
  }, [entries, activePath, project, hydrated, projectName])

  useEffect(() => {
    if (!authenticated || !showProjects) return
    fetch("/api/projects")
      .then(async (response) => {
        if (!response.ok) throw new Error("Projects could not be loaded.")
        const data = (await response.json()) as { projects: Project[] }
        setProjects(data.projects)
      })
      .catch(() => setError("Projects could not be loaded. Try again."))
  }, [authenticated, showProjects])

  useEffect(() => {
    fetch("/api/ide-runs")
      .then((response) => response.json())
      .then((data: { enabled?: boolean }) => setRunEnabled(data.enabled === true))
      .catch(() => setRunEnabled(false))
  }, [])

  const files = useMemo(() => entries.filter((entry) => entry.kind === "file"), [entries])
  const current = files.find((entry) => entry.path === activePath) ?? files[0]

  function updateContent(content: string) {
    if (!current) return
    setEntries((old) =>
      old.map((entry) => (entry.path === current.path ? { ...entry, content } : entry)),
    )
    setNotice("Unsaved changes")
  }

  function addEntry(kind: "file" | "directory") {
    const raw = window.prompt(
      `New ${kind} path`,
      kind === "file" ? "src/new-file.js" : "src/new-folder",
    )
    if (!raw) return
    const path = raw.trim().replace(/^\/+|\/+$/g, "")
    if (!safePath(path) || entries.some((entry) => entry.path === path) || entries.length >= 100) {
      setError("Choose a unique, relative path without empty, dot, or parent segments.")
      return
    }
    setEntries((old) =>
      [...old, { path, kind, ...(kind === "file" ? { content: "" } : {}) }].sort((a, b) =>
        a.path.localeCompare(b.path),
      ),
    )
    if (kind === "file") setActivePath(path)
    setNotice("Unsaved changes")
    setError("")
  }

  function renameEntry(entry: Entry) {
    const raw = window.prompt("Rename or move to path", entry.path)
    if (!raw || raw.trim() === entry.path) return
    const destination = raw.trim().replace(/^\/+|\/+$/g, "")
    const affected = entries.filter(
      (item) => item.path === entry.path || item.path.startsWith(`${entry.path}/`),
    )
    const destinations = affected.map((item) => destination + item.path.slice(entry.path.length))
    if (
      !safePath(destination) ||
      destination.startsWith(`${entry.path}/`) ||
      new Set(destinations).size !== destinations.length ||
      entries.some((item) => destinations.includes(item.path) && !affected.includes(item))
    ) {
      setError("That destination is invalid or already exists.")
      return
    }
    setEntries((old) =>
      old
        .map((item) =>
          affected.includes(item)
            ? { ...item, path: destination + item.path.slice(entry.path.length) }
            : item,
        )
        .sort((a, b) => a.path.localeCompare(b.path)),
    )
    if (activePath === entry.path || activePath.startsWith(`${entry.path}/`))
      setActivePath(destination + activePath.slice(entry.path.length))
    setNotice("Unsaved changes")
  }

  function removeEntry(entry: Entry) {
    if (!window.confirm(`Delete ${entry.path} and its contents?`)) return
    setEntries((old) =>
      old.filter((item) => item.path !== entry.path && !item.path.startsWith(`${entry.path}/`)),
    )
    if (activePath === entry.path || activePath.startsWith(`${entry.path}/`)) {
      const next = files.find(
        (item) => item.path !== entry.path && !item.path.startsWith(`${entry.path}/`),
      )
      setActivePath(next?.path ?? "")
    }
    setNotice("Unsaved changes")
  }

  async function save() {
    if (!authenticated) {
      setNotice("Draft kept in this browser. Sign in, then choose Save again to store it.")
      router.push("/login?returnTo=%2F")
      return
    }
    setBusy(true)
    setError("")
    setNotice("Saving…")
    try {
      const response = project
        ? await fetch(`/api/projects/${project.id}`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name: projectName,
              entries,
              expectedRevision: project.revision,
            }),
          })
        : await (() => {
            const body = JSON.stringify({ name: projectName, entries })
            const pendingKey = "deesse-editor-create-pending"
            const existing = localStorage.getItem(pendingKey)
            let key = crypto.randomUUID()
            if (existing) {
              try {
                const pending = JSON.parse(existing) as { body?: string; key?: string }
                if (pending.body === body && pending.key) key = pending.key
              } catch {}
            }
            localStorage.setItem(pendingKey, JSON.stringify({ body, key }))
            return fetch("/api/projects", {
              method: "POST",
              headers: { "content-type": "application/json", "idempotency-key": key },
              body,
            })
          })()
      const data = (await response.json()) as { project?: Project; code?: string; message?: string }
      if (!response.ok || !data.project)
        throw new Error(
          data.message ??
            (data.code === "PROJECT_LIMIT_REACHED"
              ? "You can have up to three active projects."
              : "Save failed. Your browser draft is still available."),
        )
      setProject(data.project)
      localStorage.removeItem(draftKey)
      localStorage.removeItem("deesse-editor-create-pending")
      setNotice("Saved and confirmed by the server")
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Save failed. Your draft is still available.",
      )
      setNotice("Unsaved changes")
    } finally {
      setBusy(false)
    }
  }

  async function openProject(id: string) {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/projects/${id}`)
      const data = (await response.json()) as { project: Project; entries: Entry[] }
      if (!response.ok) throw new Error("Project could not be opened.")
      setProject(data.project)
      setProjectName(data.project.name)
      setEntries(data.entries)
      setActivePath(data.entries.find((entry) => entry.kind === "file")?.path ?? "")
      setShowProjects(false)
      setNotice(`Saved revision ${data.project.revision}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Project could not be opened.")
    } finally {
      setBusy(false)
    }
  }

  async function createProject() {
    setProject(null)
    setProjectName("Untitled project")
    setEntries(initialEntries)
    setActivePath("src/main.js")
    setShowProjects(false)
    setNotice("New local draft — choose Save to create a project.")
  }

  async function deleteProject(id: string) {
    if (!window.confirm("Delete this project? This cannot be undone.")) return
    const response = await fetch(`/api/projects/${id}`, { method: "DELETE" })
    if (!response.ok) {
      setError("Project could not be deleted.")
      return
    }
    setProjects((old) => old.filter((item) => item.id !== id))
    if (project?.id === id) {
      setProject(null)
      setNotice("Project deleted. Current editor contents remain as a local draft.")
    }
  }

  async function runCode() {
    if (!runEnabled || !current) return
    setBusy(true)
    setError("")
    setRunOutput("Requesting preview admission…")
    const key = crypto.randomUUID()
    try {
      const request = () =>
        fetch("/api/ide-runs", {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": key },
          body: JSON.stringify({ entries, entryPath: current.path }),
        })
      let response = await request()
      if (response.status === 428) response = await request()
      const data = (await response.json()) as {
        run?: { status: string; output: string; exitCode: number | null }
        message?: string
      }
      if (!response.ok || !data.run)
        throw new Error(data.message ?? "Run was denied before sandbox creation.")
      const label =
        data.run.status === "completed"
          ? "Finished (exit " + (data.run.exitCode ?? "unknown") + ")"
          : data.run.status === "timed_out"
            ? "Stopped after the preview time limit"
            : data.run.status === "output_limited"
              ? "Output capped"
              : "Run failed"
      setRunOutput(label + "\n" + data.run.output)
    } catch (reason) {
      setRunOutput("No preview output.")
      setError(reason instanceof Error ? reason.message : "Run was unavailable.")
    } finally {
      setBusy(false)
    }
  }

  const rows = entries
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path))
    .filter((entry) => {
      const parts = entry.path.split("/")
      return !parts
        .slice(1)
        .some((_part, index) => collapsedDirectories.includes(parts.slice(0, index + 1).join("/")))
    })
  return (
    <main className="editor-shell">
      <header className="editor-header">
        <Link className="brand" href="/" aria-label="Deesse Editor home">
          <span className="brand-mark">D</span>
          <span>
            Deesse<span className="brand-light"> Editor</span>
          </span>
        </Link>
        <div className="header-center">
          <span className="project-dot" />
          <input
            aria-label="Project name"
            className="project-name"
            value={projectName}
            onChange={(event) => {
              setProjectName(event.target.value)
              setNotice("Unsaved changes")
            }}
          />
          <span className="unsaved-pill">{notice.includes("Saved") ? "Saved" : "Local draft"}</span>
        </div>
        <div className="header-actions">
          {authenticated ? (
            <>
              <button className="quiet-button" onClick={() => setShowProjects(!showProjects)}>
                Projects
              </button>
              <AccountMenu />
            </>
          ) : (
            <>
              <Link className="quiet-button" href="/login?returnTo=%2F">
                Log in
              </Link>
              <Link className="signup-button" href="/signup?returnTo=%2F">
                Sign up
              </Link>
            </>
          )}
          <button className="save-button" disabled={busy} onClick={() => void save()}>
            <span aria-hidden="true">↥</span> Save
          </button>
        </div>
      </header>
      <section className="workspace" aria-label="Code editor workspace">
        <aside className="activity-rail" aria-label="Workspace tools">
          <button aria-label="Files" className="rail-active" onClick={() => setTreeOpen(true)}>
            ▤
          </button>
          <button aria-label="Search" title="Search">
            ⌕
          </button>
          <button aria-label="Settings" title="Settings">
            ⚙
          </button>
        </aside>
        <aside className={`file-sidebar ${treeOpen ? "" : "sidebar-collapsed"}`}>
          <div className="sidebar-title">
            <span>EXPLORER</span>
            <span className="tree-actions">
              <button aria-label="New file" onClick={() => addEntry("file")}>
                ＋
              </button>
              <button aria-label="New folder" onClick={() => addEntry("directory")}>
                ▱
              </button>
              <button aria-label="Collapse explorer" onClick={() => setTreeOpen(false)}>
                ‹
              </button>
            </span>
          </div>
          <button className="root-folder" onClick={() => setTreeOpen(!treeOpen)}>
            ⌄ &nbsp; {projectName.toUpperCase()}
          </button>
          {treeOpen && (
            <ul aria-label="Project files" className="file-list" role="tree">
              {rows.map((entry) => {
                const depth = entry.path.split("/").length - 1
                const name = entry.path.split("/").at(-1) ?? entry.path
                return (
                  <li
                    aria-level={depth + 1}
                    key={entry.path}
                    role="treeitem"
                    style={{ paddingLeft: 12 + depth * 14 }}
                  >
                    <button
                      aria-current={entry.path === activePath ? "page" : undefined}
                      aria-expanded={
                        entry.kind === "directory"
                          ? !collapsedDirectories.includes(entry.path)
                          : undefined
                      }
                      className={`file-row ${entry.path === activePath ? "file-selected" : ""}`}
                      onClick={() =>
                        entry.kind === "file"
                          ? setActivePath(entry.path)
                          : setCollapsedDirectories((old) =>
                              old.includes(entry.path)
                                ? old.filter((path) => path !== entry.path)
                                : [...old, entry.path],
                            )
                      }
                    >
                      {entry.kind === "directory" ? (
                        <span className="file-icon folder-icon">
                          {collapsedDirectories.includes(entry.path) ? "›" : "⌄"}
                        </span>
                      ) : (
                        <span
                          className={`file-icon ${name.endsWith(".js") || name.endsWith(".ts") ? "js-icon" : "text-icon"}`}
                        >
                          {name.endsWith(".md") ? "M" : name.endsWith(".ts") ? "TS" : "JS"}
                        </span>
                      )}
                      <span>{name}</span>
                    </button>
                    <span className="row-actions">
                      <button
                        aria-label={`Rename ${entry.path}`}
                        onClick={() => renameEntry(entry)}
                      >
                        ⋯
                      </button>
                      <button
                        aria-label={`Delete ${entry.path}`}
                        onClick={() => removeEntry(entry)}
                      >
                        ×
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="sidebar-foot">
            {files.length} files <span>·</span>{" "}
            {entries.filter((entry) => entry.kind === "directory").length} folders
          </div>
        </aside>
        <div className="editor-area">
          <div className="tab-bar">
            {current ? (
              <div className="tab active-tab">
                <span className="js-icon file-icon">
                  {current.path.endsWith(".ts") ? "TS" : current.path.endsWith(".md") ? "M" : "JS"}
                </span>
                {current.path}
                <span className="tab-dirty">●</span>
              </div>
            ) : (
              <div className="tab">No file selected</div>
            )}
            <div className="tab-spacer" />
            <span className="revision-label">
              {project ? `REV ${project.revision}` : "UNSAVED"}
            </span>
          </div>
          <div className="breadcrumbs">
            {current?.path.split("/").map((part, index, parts) => (
              <span key={`${part}-${index}`}>
                {index > 0 && <b>›</b>}
                {part}
                {index < parts.length - 1 && <b>›</b>}
              </span>
            ))}
          </div>
          <div className="code-wrap">
            {current ? (
              <EditorCode
                key={current.path}
                path={current.path}
                language={
                  current.path.endsWith(".ts")
                    ? "typescript"
                    : current.path.endsWith(".md")
                      ? "markdown"
                      : "javascript"
                }
                value={current.content ?? ""}
                onChange={updateContent}
              />
            ) : (
              <div className="empty-editor">Create or select a file to start editing.</div>
            )}
          </div>
          <footer className="status-bar">
            <span>
              <i />{" "}
              {current?.path.endsWith(".ts")
                ? "TypeScript"
                : current?.path.endsWith(".md")
                  ? "Markdown"
                  : "JavaScript"}
            </span>
            <span>UTF-8</span>
            <span>Spaces: 2</span>
            <span className="status-spacer" />
            <span>{project ? `Revision ${project.revision}` : "Browser draft"}</span>
          </footer>
          <section className="run-panel">
            <div className="run-heading">
              <div>
                <span className="terminal-icon">›_</span>
                <strong>OUTPUT</strong>
                <span className="output-label">PREVIEW ONLY</span>
              </div>
              <div className="run-controls">
                <button
                  disabled={!runEnabled || busy || !current}
                  title={
                    runEnabled
                      ? "Run in the protected preview sandbox"
                      : "Run is unavailable until preview admission is configured"
                  }
                  className="run-button"
                  onClick={() => void runCode()}
                >
                  ▶ &nbsp;Run
                </button>
                <button aria-label="Clear output" onClick={() => setRunOutput("Output cleared.")}>
                  Clear
                </button>
              </div>
            </div>
            <pre aria-live="polite">{runOutput}</pre>
          </section>
        </div>
        <aside className="minimap" aria-hidden="true">
          <div />
          <div />
          <div />
          <div />
          <div />
          <div />
          <div />
          <div />
        </aside>
      </section>
      {(notice || error) && (
        <div
          aria-live="polite"
          className={`toast ${error ? "toast-error" : ""}`}
          role={error ? "alert" : "status"}
        >
          {error || notice}
          <button
            aria-label="Dismiss message"
            onClick={() => {
              setError("")
              setNotice("")
            }}
          >
            ×
          </button>
        </div>
      )}
      {showProjects && (
        <div className="modal-backdrop" role="presentation" onClick={() => setShowProjects(false)}>
          <section
            aria-label="Your projects"
            aria-modal="true"
            className="projects-modal"
            role="dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-heading">
              <div>
                <h2>Your projects</h2>
                <p>Only projects saved to your account appear here.</p>
              </div>
              <button aria-label="Close projects" onClick={() => setShowProjects(false)}>
                ×
              </button>
            </div>
            <button className="new-project-button" onClick={() => void createProject()}>
              ＋ &nbsp; New local draft
            </button>
            <div className="project-list">
              {projects.length ? (
                projects.map((item) => (
                  <article key={item.id} className="project-card">
                    <button className="open-project" onClick={() => void openProject(item.id)}>
                      <strong>{item.name}</strong>
                      <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                    </button>
                    <button
                      aria-label={`Delete ${item.name}`}
                      onClick={() => void deleteProject(item.id)}
                    >
                      Delete
                    </button>
                  </article>
                ))
              ) : (
                <p className="empty-projects">
                  No saved projects yet. Save your current draft to create one.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
