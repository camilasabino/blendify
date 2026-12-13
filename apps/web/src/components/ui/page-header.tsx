type PageHeaderProps = Readonly<{
  eyebrow?: string
  title: string
  description?: string
}>

export function PageHeader({ eyebrow, title, description }: PageHeaderProps) {
  return (
    <header className="space-y-2">
      {eyebrow ? <p className="text-eyebrow text-accent-fg">{eyebrow}</p> : null}
      <h1 className="type-headline text-ink">
        {title}
      </h1>
      {description ? (
        <p className="type-lede max-w-[62ch] pt-1 text-ink-secondary">
          {description}
        </p>
      ) : null}
    </header>
  )
}
