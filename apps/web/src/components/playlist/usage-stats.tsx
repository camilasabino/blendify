import { type ReactNode, useState } from 'react'
import { Music2 } from 'lucide-react'
import type { RankedSeedUsage, UserUsageStats } from '@/lib/api'
import { SpotifyArtwork } from '@/components/brand/spotify-artwork'
import { SpotifyAttribution } from '@/components/brand/spotify-attribution'
import { GenreIcon } from '@/components/genres/genre-icon'
import { useGenreLabel } from '@/components/genres/genre-labels'
import { EmptyState } from '@/components/ui/feedback'
import { useT } from '@/i18n/use-t'
import { resolveSpotifyUrl } from '@/lib/spotify-links'
import { barWidthPercent, isUsageStatsEmpty } from '@/lib/usage-stats'
import { cn, focusRing } from '@/lib/utils'

function StatFact({
  label,
  value,
}: Readonly<{
  label: string
  value: number | string
}>) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <dd className="type-control font-semibold tabular-nums text-ink">
        {value}
      </dd>
      <dt className="type-caption text-ink-secondary">{label}</dt>
    </div>
  )
}

function ArtistAvatarFallback() {
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-selected-strong text-ink-secondary ring-1 ring-divider"
      aria-hidden
    >
      <Music2 className="size-4" strokeWidth={1.75} />
    </span>
  )
}

function ArtistAvatar({
  imageUrl,
}: Readonly<{ imageUrl: string | undefined }>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (!imageUrl || imageUrl === failedUrl) {
    return <ArtistAvatarFallback />
  }

  return (
    <SpotifyArtwork
      src={imageUrl}
      shape="circle"
      loading="lazy"
      className="size-10"
      onError={() => setFailedUrl(imageUrl)}
    />
  )
}

function ArtistLeading({
  imageUrl,
  href,
  label,
}: Readonly<{
  imageUrl: string | undefined
  href: string | null
  label: string
}>) {
  const avatar = <ArtistAvatar imageUrl={imageUrl} />
  if (!href || !imageUrl) {
    return avatar
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn('shrink-0 rounded-full', focusRing)}
    >
      {avatar}
    </a>
  )
}

function ArtistName({
  name,
  href,
  label,
}: Readonly<{ name: string; href: string | null; label: string }>) {
  if (!href) {
    return name
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn(
        'rounded-control underline-offset-4 transition-colors hover:text-link hover:underline',
        focusRing,
      )}
    >
      {name}
    </a>
  )
}

function genreRankLeading(item: RankedSeedUsage) {
  return (
    <GenreIcon
      name={item.name}
      id={item.seedKey}
      className="size-10 bg-selected-strong text-ink ring-1 ring-divider"
      iconClassName="size-4"
    />
  )
}

function RankBarRow({
  item,
  index,
  max,
  leading,
  displayName,
}: Readonly<{
  item: RankedSeedUsage
  index: number
  max: number
  leading: (item: RankedSeedUsage) => ReactNode
  displayName: (item: RankedSeedUsage) => ReactNode
}>) {
  const t = useT()
  const countLabel =
    item.useCount === 1
      ? t('stats.useCountOne')
      : t('stats.useCountMany', { count: item.useCount })

  return (
    <li className="flex items-center gap-3 py-3">
      <span className="w-6 shrink-0 text-right type-caption tabular-nums text-ink-muted">
        {index + 1}
      </span>
      {leading(item)}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span
            className="min-w-0 line-clamp-2 type-control font-semibold text-ink [overflow-wrap:anywhere] sm:line-clamp-none sm:truncate"
            title={item.name}
          >
            {displayName(item)}
          </span>
          <span className="type-caption shrink-0 tabular-nums text-ink-secondary">
            {countLabel}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-track">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-200 ease-standard motion-reduce:transition-none"
            style={{ width: `${barWidthPercent(item.useCount, max)}%` }}
          />
        </div>
      </div>
    </li>
  )
}

function RankBars({
  title,
  items,
  empty,
  leading,
  displayName,
  footer,
}: Readonly<{
  title: string
  items: RankedSeedUsage[]
  empty: string
  leading: (item: RankedSeedUsage) => ReactNode
  displayName: (item: RankedSeedUsage) => ReactNode
  footer?: ReactNode
}>) {
  const max = items.reduce(
    (highest, item) => Math.max(highest, item.useCount),
    0,
  )

  return (
    <section className="min-w-0 space-y-3">
      <h2 className="type-heading text-ink">{title}</h2>
      {items.length === 0 ? (
        <p className="type-caption text-ink-muted">{empty}</p>
      ) : (
        <ol className="divide-y divide-row-line">
          {items.map((item, index) => (
            <RankBarRow
              key={item.seedKey || item.name}
              item={item}
              index={index}
              max={max}
              leading={leading}
              displayName={displayName}
            />
          ))}
        </ol>
      )}
      {items.length > 0 ? footer : null}
    </section>
  )
}

export function UsageStatsView({
  stats,
  artistImages = {},
  artistUrls = {},
}: Readonly<{
  stats: UserUsageStats
  artistImages?: Readonly<Record<string, string>>
  artistUrls?: Readonly<Record<string, string>>
}>) {
  const t = useT()
  const genreLabel = useGenreLabel()
  const artistHref = (item: RankedSeedUsage) =>
    resolveSpotifyUrl('artist', artistUrls[item.seedKey], item.seedKey)

  if (isUsageStatsEmpty(stats)) {
    return (
      <EmptyState
        title={t('stats.emptyTitle')}
        body={t('stats.emptyBody')}
        action={{ to: '/app/mix', label: t('stats.emptyCta') }}
      />
    )
  }

  return (
    <div className="space-y-10">
      <section aria-label={t('stats.overview')}>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <StatFact
            label={t('stats.uniqueArtists')}
            value={stats.uniqueArtists}
          />
          <StatFact
            label={t('stats.uniqueGenres')}
            value={stats.uniqueGenres}
          />
          <StatFact
            label={t('stats.artistMixes')}
            value={stats.artistMixCount}
          />
          <StatFact label={t('stats.genreMixes')} value={stats.genreMixCount} />
        </dl>
      </section>

      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <RankBars
          title={t('stats.topArtists')}
          items={stats.topArtists}
          empty={t('stats.topEmpty')}
          leading={(item) => (
            <ArtistLeading
              imageUrl={artistImages[item.seedKey]}
              href={artistHref(item)}
              label={t('spotify.openArtist', { name: item.name })}
            />
          )}
          displayName={(item) => (
            <ArtistName
              name={item.name}
              href={artistHref(item)}
              label={t('spotify.openArtist', { name: item.name })}
            />
          )}
          footer={
            <SpotifyAttribution
              label={t('attribution.artistImages')}
              className="text-ink-muted"
            />
          }
        />
        <RankBars
          title={t('stats.topGenres')}
          items={stats.topGenres}
          empty={t('stats.topEmpty')}
          leading={genreRankLeading}
          displayName={(item) =>
            genreLabel({ id: item.seedKey, name: item.name })
          }
        />
      </div>
    </div>
  )
}
