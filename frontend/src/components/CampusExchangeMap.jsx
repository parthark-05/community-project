import { Map, MapControls, MapMarker, MapRoute, MarkerContent, MarkerTooltip } from './ui/map.tsx'

const campus = { longitude: 77.51838, latitude: 12.90179 }

const sampleLocations = {
  Mira: { longitude: 77.5267, latitude: 12.9088 },
  Aarav: { longitude: 77.5141, latitude: 12.9071 },
  Ishita: { longitude: 77.5333, latitude: 12.885 },
  Kabir: { longitude: 77.492, latitude: 12.9145 },
}

export default function CampusExchangeMap({ match }) {
  const partner = sampleLocations[match.name] || { longitude: 77.523, latitude: 12.906 }
  const center = [(campus.longitude + partner.longitude) / 2, (campus.latitude + partner.latitude) / 2]
  const route = [[campus.longitude, campus.latitude], [partner.longitude, partner.latitude]]

  return (
    <section className="campus-map-shell" aria-label="Example map for this skill exchange">
      <div className="campus-map-heading">
        <span>AROUND RNSIT</span>
        <small>Straight-line sample · demo locations</small>
      </div>
      <div className="campus-map-frame">
        <Map className="campus-map-canvas" center={center} zoom={13.2} theme="dark" scrollZoom={false} attributionControl={{ compact: false }}>
          <MapControls position="top-right" showZoom className="campus-map-zoom-controls" />
          <MapRoute coordinates={route} color="#0D9488" width={4} opacity={0.95} interactive={false} />
          <MapMarker longitude={campus.longitude} latitude={campus.latitude}>
            <MarkerContent><span className="campus-map-marker campus-map-marker-campus">R</span></MarkerContent>
            <MarkerTooltip className="campus-map-tooltip">RNSIT campus</MarkerTooltip>
          </MapMarker>
          <MapMarker longitude={partner.longitude} latitude={partner.latitude}>
            <MarkerContent><span className="campus-map-marker campus-map-marker-partner">{match.initial}</span></MarkerContent>
            <MarkerTooltip className="campus-map-tooltip">{match.name} · sample location</MarkerTooltip>
          </MapMarker>
        </Map>
        <div className="campus-map-legend" aria-hidden="true"><span><i className="legend-campus" /> Campus</span><span><i className="legend-partner" /> Match</span></div>
      </div>
      <p className="campus-map-disclaimer">Sample map positions only. KalaSetu does not track live student locations.</p>
    </section>
  )
}
