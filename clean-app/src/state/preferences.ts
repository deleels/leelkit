// The design has a light theme only.
export function applyThemeToDom(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = 'light';
  }
}
