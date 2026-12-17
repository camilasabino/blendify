import { Component, type ErrorInfo, type ReactNode } from 'react'

export type BoundaryFailure = Readonly<{
  error: unknown
  failures: number
  reset: () => void
}>

type RuntimeErrorBoundaryProps = Readonly<{
  children: ReactNode
  fallback: (failure: BoundaryFailure) => ReactNode
  resetKeys?: readonly unknown[]
}>

type RuntimeErrorBoundaryState = {
  failed: boolean
  error: unknown
  failures: number
  resetKeys: readonly unknown[] | undefined
}

function keysChanged(
  previous: readonly unknown[] = [],
  next: readonly unknown[] = [],
): boolean {
  return (
    previous.length !== next.length ||
    previous.some((key, index) => !Object.is(key, next[index]))
  )
}

export class RuntimeErrorBoundary extends Component<
  RuntimeErrorBoundaryProps,
  RuntimeErrorBoundaryState
> {
  state: RuntimeErrorBoundaryState = {
    failed: false,
    error: null,
    failures: 0,
    resetKeys: this.props.resetKeys,
  }

  static getDerivedStateFromError(error: unknown): Partial<RuntimeErrorBoundaryState> {
    return { failed: true, error }
  }

  static getDerivedStateFromProps(
    props: RuntimeErrorBoundaryProps,
    state: RuntimeErrorBoundaryState,
  ): Partial<RuntimeErrorBoundaryState> | null {
    if (!keysChanged(state.resetKeys, props.resetKeys)) {
      return null
    }
    return { failed: false, error: null, failures: 0, resetKeys: props.resetKeys }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Melofuse render failure', error, info.componentStack)
    this.setState((state) => ({ failures: state.failures + 1 }))
  }

  private readonly retry = (): void => {
    this.setState({ failed: false, error: null })
  }

  render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children
    }
    return this.props.fallback({
      error: this.state.error,
      failures: this.state.failures,
      reset: this.retry,
    })
  }
}
