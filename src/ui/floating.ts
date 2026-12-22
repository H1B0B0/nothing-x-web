type FloatingApi = { requestWindow: (options: { width: number; height: number }) => Promise<Window> }
const pip = (window as Window & { documentPictureInPicture?: FloatingApi }).documentPictureInPicture
export const canFloat = Boolean(pip && window.top === window)

export async function floatingWindow(width: number, height: number, title: string) {
  const view = await pip!.requestWindow({ width, height })
  view.document.title = title
  view.document.documentElement.lang = "fr"
  view.document.documentElement.classList.toggle(
    "light",
    document.documentElement.classList.contains("light"),
  )
  document
    .querySelectorAll('style, link[rel="stylesheet"]')
    .forEach((node) => view.document.head.append(node.cloneNode(true)))
  return view
}
