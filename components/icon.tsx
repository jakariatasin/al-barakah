import type { LucideIcon } from 'lucide-react'

export function Icon({
  icon: Glyph,
  size = 18,
  className,
}: {
  icon: LucideIcon
  size?: number
  className?: string
}) {
  return (
    <Glyph
      size={size}
      strokeWidth={1.75}
      absoluteStrokeWidth
      aria-hidden
      className={className ? `icon ${className}` : 'icon'}
    />
  )
}
