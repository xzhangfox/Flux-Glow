import { useCallback, useEffect, useRef, useState } from 'react'

// Undo and redo for an editor's state. Every change is recorded, but a
// burst of them (a slider dragged, an overlay moved) is one step: the
// state before the burst and the one it settled on.

const SETTLE_MS = 400

/** `value`: the state now (a new object only when something in it
 *  changed: fields are compared one by one). `apply`: puts a recorded
 *  state back. */
export function useHistory<T extends object>(value: T, apply: (v: T) => void) {
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])
  const current = useRef(value)
  const base = useRef<T | null>(null)
  const timer = useRef(0)
  const restoring = useRef<T | null>(null)
  const [, bump] = useState(0)

  const commit = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = 0
    if (base.current && !same(base.current, current.current)) {
      past.current.push(base.current)
      if (past.current.length > 100) past.current.shift()
      future.current = []
      bump((n) => n + 1)
    }
    base.current = null
  }, [])

  useEffect(() => {
    if (restoring.current) {
      const was = restoring.current
      restoring.current = null
      if (same(was, value)) {
        current.current = value
        return
      }
    }
    if (same(current.current, value)) return
    if (!base.current) base.current = current.current
    current.current = value
    clearTimeout(timer.current)
    timer.current = window.setTimeout(commit, SETTLE_MS)
  }, [value, commit])

  useEffect(() => () => clearTimeout(timer.current), [])

  const undo = useCallback(() => {
    commit()
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(current.current)
    current.current = prev
    restoring.current = prev
    apply(prev)
    bump((n) => n + 1)
  }, [apply, commit])

  const redo = useCallback(() => {
    commit()
    const next = future.current.pop()
    if (!next) return
    past.current.push(current.current)
    current.current = next
    restoring.current = next
    apply(next)
    bump((n) => n + 1)
  }, [apply, commit])

  /** Forget everything (a fresh start: nothing before it to go back to). */
  const reset = useCallback((v: T) => {
    clearTimeout(timer.current)
    timer.current = 0
    base.current = null
    past.current = []
    future.current = []
    current.current = v
    restoring.current = v
    bump((n) => n + 1)
  }, [])

  return { undo, redo, reset, canUndo: past.current.length > 0 || (!!base.current && !same(base.current, current.current)), canRedo: future.current.length > 0 }
}

function same<T extends object>(a: T, b: T) {
  if (a === b) return true
  const ka = Object.keys(a) as (keyof T)[]
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}
