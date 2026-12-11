"use client"

import Editor from "@monaco-editor/react"
import { Component, useEffect, useState, type ReactNode } from "react"

type Props = { path: string; language: string; value: string; onChange: (value: string) => void }
type BoundaryState = { failed: boolean }

class EditorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  BoundaryState
> {
  state: BoundaryState = { failed: false }
  static getDerivedStateFromError(): BoundaryState {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function EditorSurface({
  path,
  language,
  value,
  onChange,
  onRetry,
}: Props & { onRetry: () => void }) {
  const [workerFailed, setWorkerFailed] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!ready) setWorkerFailed(true)
    }, 15_000)
    const onError = (event: ErrorEvent) => {
      if (/monaco|editor|worker/i.test(event.message)) setWorkerFailed(true)
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      if (/monaco|editor|worker/i.test(String(event.reason))) setWorkerFailed(true)
    }
    window.addEventListener("error", onError)
    window.addEventListener("unhandledrejection", onRejection)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("error", onError)
      window.removeEventListener("unhandledrejection", onRejection)
    }
  }, [ready])
  if (workerFailed)
    return (
      <div className="editor-recovery">
        <p role="status">The editor worker did not load. Your source is available below.</p>
        <button className="recovery-retry" onClick={onRetry}>
          Retry editor
        </button>
        <textarea
          aria-label={"Code editor for " + path}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="code-editor recovery-textarea"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    )
  return (
    <div className="monaco-root">
      <Editor
        height="100%"
        language={language}
        loading={
          <textarea
            aria-label={"Loading code editor for " + path}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="code-editor recovery-textarea"
            spellCheck={false}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        }
        onChange={(next) => onChange(next ?? "")}
        onMount={() => setReady(true)}
        options={{
          accessibilitySupport: "on",
          automaticLayout: true,
          fontSize: 13,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          tabSize: 2,
          wordWrap: "off",
          padding: { top: 16 },
        }}
        path={path}
        theme="vs-dark"
        value={value}
      />
    </div>
  )
}

export function EditorCode(props: Props) {
  const [generation, setGeneration] = useState(0)
  const fallback = (
    <div className="editor-recovery">
      <p role="status">Editor features did not load. Your source is available below.</p>
      <button className="recovery-retry" onClick={() => setGeneration((value) => value + 1)}>
        Retry editor
      </button>
      <textarea
        aria-label={"Code editor for " + props.path}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className="code-editor recovery-textarea"
        spellCheck={false}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  )
  return (
    <EditorBoundary key={generation} fallback={fallback}>
      <EditorSurface
        key={generation}
        {...props}
        onRetry={() => setGeneration((value) => value + 1)}
      />
    </EditorBoundary>
  )
}
