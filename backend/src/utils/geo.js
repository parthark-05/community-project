import { VERIFICATION_RULES } from './sessionRules.js'

const EARTH_RADIUS_KM = 6371.0088
const toRadians = (degrees) => (degrees * Math.PI) / 180

// Haversine formula: the distance over the Earth's surface between two points
export function distanceKm(a, b) {
  const dLat = toRadians(b.latitude - a.latitude)
  const dLng = toRadians(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2
  // Math.min guards against rounding pushing the value just above 1
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

const { campus } = VERIFICATION_RULES

// Whether a reported position is close enough to the campus centre (the edge counts)
export const isWithinCampus = (point) => distanceKm(point, campus) * 1000 <= campus.radiusMetres
