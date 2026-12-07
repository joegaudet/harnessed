import { modifier } from 'ember-modifier'

/** Gives each code block a button that copies its text (BRAND.md section 12). */
export function addCopyButtons(element: HTMLElement): void {
  for (const pre of element.querySelectorAll<HTMLElement>('pre')) {
    if (pre.parentElement?.classList.contains('code-block')) continue
    const wrapper = document.createElement('div')
    wrapper.className = 'code-block'
    pre.replaceWith(wrapper)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'code-copy'
    button.setAttribute('aria-label', 'Copy code')
    button.textContent = 'Copy'
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(pre.textContent ?? '').then(() => {
        button.textContent = 'Copied'
        setTimeout(() => (button.textContent = 'Copy'), 1500)
      })
    })
    wrapper.append(pre, button)
  }
}

/** Runs once the prose is in the DOM, and again as parts of it render later. */
export const copyButtons = modifier((element: HTMLElement) => {
  const run = () => addCopyButtons(element)
  // Adding a button is itself a mutation, but the second pass finds nothing new and stops.
  const observer = new MutationObserver(run)
  observer.observe(element, { childList: true, subtree: true })
  run()
  return () => observer.disconnect()
})
