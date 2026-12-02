import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

export interface MapUnitMarker {
  id: string;
  name: string;
  address: string;
  distanceKm: number | null;
  latitude: number | null;
  longitude: number | null;
}

interface LeafletMapProps {
  userCoords: { latitude: number; longitude: number };
  units: MapUnitMarker[];
}

const unitMarkerIcon = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

function buildPopupContent(unit: MapUnitMarker): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'text-xs leading-relaxed';

  const title = document.createElement('p');
  title.className = 'font-bold text-gray-900';
  title.textContent = unit.name;
  wrapper.appendChild(title);

  const address = document.createElement('p');
  address.className = 'mt-1 text-gray-600';
  address.textContent = unit.address;
  wrapper.appendChild(address);

  const distance = document.createElement('p');
  distance.className = 'mt-1 font-medium text-emerald-700';
  distance.textContent =
    unit.distanceKm !== null
      ? `Distância: ${unit.distanceKm.toFixed(1)} km`
      : 'Distância não informada';
  wrapper.appendChild(distance);

  return wrapper;
}

function LeafletMap({ userCoords, units }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [userCoords.latitude, userCoords.longitude],
      zoom: 13,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [userCoords.latitude, userCoords.longitude]);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const bounds = L.latLngBounds([[userCoords.latitude, userCoords.longitude]]);

    L.circleMarker([userCoords.latitude, userCoords.longitude], {
      radius: 7,
      color: '#065f46',
      fillColor: '#10b981',
      fillOpacity: 0.9,
      weight: 2,
    })
      .bindPopup('Sua localização atual')
      .addTo(layerGroup);

    const validUnits = units.filter(
      (u): u is MapUnitMarker & { latitude: number; longitude: number } =>
        typeof u.latitude === 'number' &&
        Number.isFinite(u.latitude) &&
        typeof u.longitude === 'number' &&
        Number.isFinite(u.longitude),
    );

    validUnits.forEach((unit) => {
      L.marker([unit.latitude, unit.longitude], { icon: unitMarkerIcon })
        .bindPopup(buildPopupContent(unit))
        .addTo(layerGroup);
      bounds.extend([unit.latitude, unit.longitude]);
    });

    if (validUnits.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else {
      map.setView([userCoords.latitude, userCoords.longitude], 13);
    }
  }, [userCoords, units]);

  return (
    <div
      ref={containerRef}
      className="h-48 w-full rounded-md sm:h-56"
      aria-label="Mapa interativo das unidades próximas"
    />
  );
}

export default LeafletMap;
