import { createContext, createElement, lazy, useContext, useState, type ComponentType } from 'react'

// Loaded when its lane opens. A chunk that cannot load (offline, or replaced by a deploy) must not blank the app.
// "Try again" re-imports in place, keeping what the app holds. React.lazy keeps its first result, so each
// attempt needs a new one. Some browsers also keep a failed import() and a deploy removes the old file, so
// "Reload the page" stays.
export function lazyLane<P extends object>(name: string, load: () => Promise<ComponentType<P>>) {
  const Retry = createContext(() => {})
  function Failed() {
    const retry = useContext(Retry)
    return (
      <p role="alert">
        {name} could not load.{' '}
        <button className="desk-action" onClick={retry}>Try again</button>{' '}
        <button className="desk-action" onClick={() => window.location.reload()}>Reload the page</button>
      </p>
    )
  }
  const attempt = () =>
    lazy(() =>
      load().then(
        (component) => ({ default: component }),
        (e: unknown) => {
          console.error(e)
          return { default: Failed as ComponentType<P> }
        },
      ),
    )
  let current = attempt()
  return function Lane(props: P) {
    const [, setAttempts] = useState(0)
    function retry() {
      current = attempt()
      setAttempts((n) => n + 1)
    }
    return <Retry.Provider value={retry}>{createElement(current as unknown as ComponentType<P>, props)}</Retry.Provider>
  }
}
