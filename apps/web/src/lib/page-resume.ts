export function onPageResume(callback: () => void): () => void {
  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      callback()
    }
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('focus', callback)
  window.addEventListener('pageshow', callback)
  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', callback)
    window.removeEventListener('pageshow', callback)
  }
}
