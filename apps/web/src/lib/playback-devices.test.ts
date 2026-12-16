import { describe, expect, it } from 'vitest'
import type { PlaybackDeviceDto } from '@melofuse/contracts'
import {
  compatiblePlaybackDevices,
  resolvePlaybackDevice,
  resolvedDeviceId,
} from '@/lib/playback-devices'

function device(
  partial: Partial<PlaybackDeviceDto> & Pick<PlaybackDeviceDto, 'id' | 'name'>,
): PlaybackDeviceDto {
  return {
    type: 'Computer',
    isActive: false,
    ...partial,
  }
}

describe('compatiblePlaybackDevices', () => {
  it('drops devices without a usable id', () => {
    expect(
      compatiblePlaybackDevices([
        device({ id: 'a', name: 'A' }),
        device({ id: '  ', name: 'Blank' }),
        device({ id: '', name: 'Empty' }),
      ]),
    ).toEqual([device({ id: 'a', name: 'A' })])
  })
})

describe('resolvePlaybackDevice', () => {
  it('returns none when no compatible devices exist', () => {
    expect(resolvePlaybackDevice([], null)).toEqual({ status: 'none' })
  })

  it('keeps an explicit selection while it remains available', () => {
    const devices = [
      device({ id: 'phone', name: 'Phone', isActive: true }),
      device({ id: 'mac', name: 'Mac' }),
    ]
    expect(resolvePlaybackDevice(devices, 'mac')).toEqual({
      status: 'explicit',
      device: devices[1],
    })
  })

  it('invalidates a stale explicit selection and continues resolution', () => {
    const devices = [device({ id: 'mac', name: 'Mac', isActive: true })]
    expect(resolvePlaybackDevice(devices, 'gone')).toEqual({
      status: 'auto',
      device: devices[0],
    })
  })

  it('auto-selects a single unequivocal active device', () => {
    const devices = [
      device({ id: 'mac', name: 'Mac', isActive: true }),
      device({ id: 'phone', name: 'Phone' }),
    ]
    expect(resolvePlaybackDevice(devices, null)).toEqual({
      status: 'auto',
      device: devices[0],
    })
  })

  it('auto-selects the only compatible device when none are active', () => {
    const devices = [device({ id: 'mac', name: 'Mac' })]
    expect(resolvePlaybackDevice(devices, null)).toEqual({
      status: 'auto',
      device: devices[0],
    })
  })

  it('requires selection when several devices exist without an unequivocal active one', () => {
    const devices = [
      device({ id: 'mac', name: 'Mac' }),
      device({ id: 'phone', name: 'Phone' }),
    ]
    expect(resolvePlaybackDevice(devices, null)).toEqual({
      status: 'needs_selection',
      devices,
    })
  })

  it('requires selection when more than one device is active', () => {
    const devices = [
      device({ id: 'mac', name: 'Mac', isActive: true }),
      device({ id: 'phone', name: 'Phone', isActive: true }),
    ]
    expect(resolvePlaybackDevice(devices, null)).toEqual({
      status: 'needs_selection',
      devices,
    })
  })

  it('does not fall back to the first device when selection is required', () => {
    const devices = [
      device({ id: 'mac', name: 'Mac' }),
      device({ id: 'phone', name: 'Phone' }),
    ]
    expect(resolvedDeviceId(resolvePlaybackDevice(devices, null))).toBeNull()
  })
})
