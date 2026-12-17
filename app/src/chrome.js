const grip = document.querySelector('#consoleGrip'),
  box = document.querySelector('#console')
function height(value) {
  const px = Math.max(65, Math.min(innerHeight * 0.55, value))
  box.style.setProperty('--console-height', px + 'px')
  grip.setAttribute('aria-valuenow', Math.round(px))
  grip.setAttribute('aria-valuemax', Math.round(innerHeight * 0.55))
}
height(145)
grip.onpointerdown = (e) => {
  grip.setPointerCapture(e.pointerId)
  grip.onpointermove = (event) =>
    height(
      box.getBoundingClientRect().bottom -
        event.clientY -
        grip.offsetHeight -
        33,
    )
}
grip.onlostpointercapture = () => (grip.onpointermove = null)
grip.onkeydown = (e) => {
  if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
  e.preventDefault()
  height(+grip.getAttribute('aria-valuenow') + (e.key === 'ArrowUp' ? 16 : -16))
}

// Keep the active file visible after panel resizing, orientation changes and zoom.
const crumb = document.querySelector('#crumb'),
  tabs = document.querySelector('#tabs')
const observer = new ResizeObserver(() => {
  crumb.scrollLeft = crumb.scrollWidth
  tabs
    .querySelector('.active')
    ?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    })
})
observer.observe(crumb)
observer.observe(tabs)
