export function webglAvailable() {
  try {
    const element = document.createElement('canvas')
    return Boolean(element.getContext('webgl2') ?? element.getContext('webgl'))
  } catch {
    return false
  }
}
