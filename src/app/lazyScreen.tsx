import { createElement, Suspense, use, type ComponentType } from 'react'

/** A screen in its own file. Once fetched it renders at once, with no loading flash. */
export function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>) {
  let loaded: ComponentType<P> | null = null
  let pending: Promise<ComponentType<P>> | null = null
  const preload = () => (pending ??= load().then((c) => (loaded = c), (e) => { pending = null; throw e }))
  function Waiting(props: P) { return createElement(use(preload()), props) }
  function Screen(props: P) {
    return loaded ? createElement(loaded, props) : <Suspense fallback={null}><Waiting {...props} /></Suspense>
  }
  return Object.assign(Screen, { preload })
}
