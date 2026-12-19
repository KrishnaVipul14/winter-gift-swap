import { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Spot } from '../../backend/src/contracts';
import presets from '../../backend/src/spots.json';

const key = import.meta.env.VITE_LOCATION_MAP_KEY;
const awsStyle = 'https://maps.geo.ap-south-1.api.aws/v2/styles/Standard/descriptor';
const style = (import.meta.env.DEV && import.meta.env.VITE_MEETUP_MAP_FIXTURE)
  || (key && awsStyle + '?key=' + encodeURIComponent(key));

const position = (spot: Spot): [number, number] => [spot.spotLng, spot.spotLat];

export function MeetupMap({ spot, onPin }: { spot: Spot; onPin?: (spot: Spot) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap>();
  const marker = useRef<Marker>();
  const latest = useRef({ spot, onPin });
  const [error, setError] = useState('');
  latest.current = { spot, onPin };

  useEffect(() => {
    if (!style || !container.current) return;
    function move(lng: number, lat: number) {
      latest.current.onPin?.({
        spotName: 'Dropped pin', spotAddress: 'Map pin', spotLat: lat,
        spotLng: ((lng + 180) % 360 + 360) % 360 - 180,
      });
    }

    let instance: MapLibreMap | undefined;
    try {
      instance = new MapLibreMap({ container: container.current, style, center: position(presets[0]), zoom: 15 });
      map.current = instance;
      const pin = new Marker({ color: '#173b30' })
        .setLngLat(position(latest.current.spot)).addTo(instance);
      pin.getElement().setAttribute('aria-label', 'Meetup pin');
      pin.getElement().addEventListener('click', event => event.stopPropagation());
      marker.current = pin;
      pin.on('dragend', () => {
        const { lng, lat } = pin.getLngLat();
        pin.setLngLat(position(latest.current.spot));
        move(lng, lat);
      });
      instance.on('click', event => move(event.lngLat.lng, event.lngLat.lat));
      instance.on('error', () => setError('Some map data could not load.'));
      instance.on('load', () => setError(''));
      instance.addControl(new NavigationControl({ showCompass: false }));
    } catch {
      setError('The map could not open on this device.');
    }

    return () => {
      marker.current?.remove();
      instance?.remove();
      marker.current = undefined;
      map.current = undefined;
    };
  }, []);

  useEffect(() => {
    marker.current?.setLngLat([spot.spotLng, spot.spotLat]);
    map.current?.jumpTo({ center: [spot.spotLng, spot.spotLat] });
  }, [spot.spotLat, spot.spotLng]);

  useEffect(() => { marker.current?.setDraggable(Boolean(onPin)); }, [onPin]);

  return <>
    {style && <div className="meetup-map" ref={container} aria-label="Meetup map" />}
    {(!style || error) && <p role="status">{error || 'The map is unavailable.'}</p>}
    <p className="muted">Pin coordinates {spot.spotLat.toFixed(7)}, {spot.spotLng.toFixed(7)}</p>
  </>;
}
