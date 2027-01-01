type SensorKind = 'tilt' | 'motion'
type PermissionAPI = { requestPermission?: () => Promise<string> }
type Status = 'granted' | 'denied' | 'unavailable' | 'insecure' | 'retry'
const grants = new WeakMap<PermissionAPI, Promise<Status>>()

export function access(kind: SensorKind, request = false): Promise<Status> {
  if (!window.isSecureContext) return Promise.resolve('insecure')
  const api = (kind === 'tilt' ? window.DeviceOrientationEvent : window.DeviceMotionEvent) as
    PermissionAPI | undefined
  if (!api) return Promise.resolve('unavailable')
  if (!api.requestPermission) return Promise.resolve('granted')
  if (!request) return grants.get(api) ?? Promise.resolve('retry')
  // Invoke both iOS permission APIs in the user gesture, before any await.
  const result = (async (): Promise<Status> => {
    try {
      return (await api.requestPermission!()) === 'granted' ? 'granted' : 'denied'
    } catch {
      return 'retry'
    }
  })()
  grants.set(api, result)
  return result
}
export const statusText = {
  insecure: 'Motion needs trusted HTTPS',
  unavailable: 'Sensor unavailable',
  denied: 'Permission denied',
  retry: 'Enable motion',
  granted: 'Motion allowed',
}
export async function requestSensors() {
  const [motion, tilt] = await Promise.all([access('motion', true), access('tilt', true)])
  return motion === tilt
    ? statusText[motion]
    : 'Motion · ' + statusText[motion] + ' / Tilt · ' + statusText[tilt]
}
