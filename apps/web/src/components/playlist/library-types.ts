import type {
  BulkLibraryAction,
  PlaylistSummary,
} from '@melofuse/contracts'

export type PendingLibraryConfirm =
  | {
      kind: 'delete' | 'spotify'
      playlist: PlaylistSummary
    }
  | {
      kind: 'bulk'
      action: BulkLibraryAction
      playlistIds: string[]
      count: number
    }
  | {
      kind: 'alert'
      title: string
      description: string
    }
