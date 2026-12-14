import { Star } from 'lucide-react'
import './RatingDisplay.css'

export function RatingDisplay({ value, max = 5 }: { value: number; max?: number }) {
  const filled = Math.round(value)
  return (
    <span className="rating-display" aria-label={`${value} de ${max}`}>
      {Array.from({ length: max }, (_, index) => (
        <Star key={index} className={index < filled ? 'rating-star filled' : 'rating-star'} aria-hidden="true" />
      ))}
    </span>
  )
}
