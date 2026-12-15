import type { PlaybackDeviceDto } from '@blendify/contracts'

export type DeviceResolution =
  | { status: 'none' }
  | { status: 'auto'; device: PlaybackDeviceDto }
  | { status: 'explicit'; device: PlaybackDeviceDto }
  | { status: 'needs_selection'; devices: readonly PlaybackDeviceDto[] }

export function compatiblePlaybackDevices(
  devices: readonly PlaybackDeviceDto[],
): PlaybackDeviceDto[] {
  return devices.filter((device) => Boolean(device.id?.trim()))
}

export function resolvePlaybackDevice(
  devices: readonly PlaybackDeviceDto[],
  explicitDeviceId: string | null,
): DeviceResolution {
  const compatible = compatiblePlaybackDevices(devices)
  if (compatible.length === 0) {
    return { status: 'none' }
  }

  if (explicitDeviceId) {
    const chosen = compatible.find((device) => device.id === explicitDeviceId)
    if (chosen) {
      return { status: 'explicit', device: chosen }
    }
  }

  const active = compatible.filter((device) => device.isActive)
  if (active.length === 1) {
    return { status: 'auto', device: active[0] }
  }

  if (compatible.length === 1) {
    return { status: 'auto', device: compatible[0] }
  }

  return { status: 'needs_selection', devices: compatible }
}

export function resolvedDeviceId(resolution: DeviceResolution): string | null {
  if (resolution.status === 'auto' || resolution.status === 'explicit') {
    return resolution.device.id
  }
  return null
}
