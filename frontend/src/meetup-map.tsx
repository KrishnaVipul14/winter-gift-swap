import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Spot } from '../../backend/src/contracts';

const key = import.meta.env.VITE_LOCATION_MAP_KEY;
const awsStyle = 'https://maps.geo.ap-south-1.api.aws/v2/styles/Standard/descriptor';
const style = (import.meta.env.DEV && import.meta.env.VITE_MEETUP_MAP_FIXTURE)
  || (key && awsStyle + '?key=' + encodeURIComponent(key));

const position = (spot: Spot): [number, number] => [spot.spotLng, spot.spotLat];

export function MeetupMap({ spot, onPin }: { spot: Spot; onPin?: (spot: Spot) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap>();
  const marker = useRef<Marker>();
  const dragging = useRef(false);
  const latest = useRef({ spot, onPin });
  const [fallback, setFallback] = useState(!style);
  const [loaded, setLoaded] = useState(false);
  latest.current = { spot, onPin };

  useEffect(() => {
    if (!style || fallback || !container.current) return;
    const timeout = setTimeout(() => setFallback(true), 8000);
    function move(lng: number, lat: number) {
      latest.current.onPin?.({
        spotName: 'Dropped pin', spotAddress: 'Map pin', spotLat: lat,
        spotLng: ((lng + 180) % 360 + 360) % 360 - 180,
      });
    }

    let instance: MapLibreMap | undefined;
    try {
      instance = new MapLibreMap({ container: container.current, style, center: position(latest.current.spot), zoom: 15 });
      map.current = instance;
      const pin = new Marker({ color: '#173b30', draggable: Boolean(latest.current.onPin) })
        .setLngLat(position(latest.current.spot)).addTo(instance);
      pin.getElement().setAttribute('aria-label', 'Meetup pin');
      pin.getElement().addEventListener('click', event => event.stopPropagation());
      marker.current = pin;
      pin.on('dragstart', () => { dragging.current = true; });
      pin.on('dragend', () => {
        dragging.current = false;
        const { lng, lat } = pin.getLngLat();
        pin.setLngLat(position(latest.current.spot));
        move(lng, lat);
      });
      instance.on('click', event => move(event.lngLat.lng, event.lngLat.lat));
      instance.on('error', () => setFallback(true));
      instance.on('load', () => { clearTimeout(timeout); setLoaded(true); });
      instance.addControl(new NavigationControl({ showCompass: false }));
    } catch {
      setFallback(true);
    }

    return () => {
      clearTimeout(timeout);
      marker.current?.remove();
      instance?.remove();
      marker.current = undefined;
      map.current = undefined;
    };
  }, [fallback]);

  useEffect(() => {
    if (dragging.current) return;
    marker.current?.setLngLat([spot.spotLng, spot.spotLat]);
    map.current?.jumpTo({ center: [spot.spotLng, spot.spotLat] });
  }, [spot.spotLat, spot.spotLng]);

  useEffect(() => { marker.current?.setDraggable(Boolean(onPin)); }, [onPin]);

  const { spotLat: lat, spotLng: lng } = spot;
  const bounds = [lng - .006, lat - .003, lng + .006, lat + .003];
  const markerParam = lat + ',' + lng;
  const osm = 'https://www.openstreetmap.org';
  const embed = osm + '/export/embed.html?' + new URLSearchParams({ bbox: bounds.join(','), layer: 'mapnik', marker: markerParam });

  return <>
    {fallback
      ? <iframe className="meetup-map" title="Meetup venue on OpenStreetMap" src={embed} referrerPolicy="strict-origin-when-cross-origin" />
      : <div className="meetup-map" ref={container} aria-label="Meetup map" />}
    {!fallback && !loaded && <p role="status">Loading map…</p>}
    {fallback && onPin && <p className="muted">Use venue search or a shortcut to change the pin.</p>}
    <a className="text-button" href={osm + '/?mlat=' + lat + '&mlon=' + lng + '#map=17/' + lat + '/' + lng}
      target="_blank" rel="noopener noreferrer">Open venue in OpenStreetMap</a>
  </>;
}
