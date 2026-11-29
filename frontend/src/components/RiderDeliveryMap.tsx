import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

type LatLng = { lat: number; lng: number };

interface RiderDeliveryMapProps {
  riderCoords: LatLng;
  /** Only drawn when known. Never substitute a guessed location. */
  shopCoords?: LatLng | null;
  customerCoords?: LatLng | null;
  shopName?: string;
  customerAddress?: string;
  /** Popup text for the rider marker, e.g. "You" in the rider app, the rider's name for customers. */
  riderLabel?: string;
  className?: string;
}

const isValid = (c?: LatLng | null): c is LatLng =>
  !!c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && !(c.lat === 0 && c.lng === 0);

// Popup content is HTML; anything user-supplied (addresses, shop names) must be escaped.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));

const dotIcon = (bg: string, glow: string, emoji: string, size: number) => L.divIcon({
  className: 'custom-map-icon',
  html: `<div style="background-color:${bg};width:${size}px;height:${size}px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 10px ${glow};border:2px solid white;"><span style="font-size:${Math.round(size / 2)}px;">${emoji}</span></div>`,
  iconSize: [size, size],
  iconAnchor: [size / 2, size / 2]
});

export const RiderDeliveryMap: React.FC<RiderDeliveryMapProps> = ({
  riderCoords,
  shopCoords,
  customerCoords,
  shopName = 'Partner shop',
  customerAddress = 'Delivery address',
  riderLabel = 'Rider',
  className = 'h-64 w-full rounded-2xl overflow-hidden'
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const hasFitRef = useRef(false);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: isValid(riderCoords) ? [riderCoords.lat, riderCoords.lng] : [20.59, 78.96],
      zoom: isValid(riderCoords) ? 15 : 4,
      zoomControl: false
    });
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const points: L.LatLngExpression[] = [];

    if (isValid(shopCoords)) {
      L.marker([shopCoords.lat, shopCoords.lng], { icon: dotIcon('#d11243', 'rgba(209,18,67,0.5)', '🥩', 30) })
        .addTo(map)
        .bindPopup(`<b>${esc(shopName)}</b><br/>Pickup`);
      points.push([shopCoords.lat, shopCoords.lng]);
    }
    if (isValid(customerCoords)) {
      L.marker([customerCoords.lat, customerCoords.lng], { icon: dotIcon('#059669', 'rgba(5,150,105,0.5)', '📍', 30) })
        .addTo(map)
        .bindPopup(`<b>Delivery</b><br/>${esc(customerAddress)}`);
      points.push([customerCoords.lat, customerCoords.lng]);
    }

    const riderStart: L.LatLngExpression = isValid(riderCoords) ? [riderCoords.lat, riderCoords.lng] : [20.59, 78.96];
    riderMarkerRef.current = L.marker(riderStart, { icon: dotIcon('#0284c7', 'rgba(2,132,199,0.6)', '🛵', 32) })
      .addTo(map)
      .bindPopup(`<b>${esc(riderLabel)}</b>`);

    if (isValid(riderCoords) && points.length > 0) {
      map.fitBounds(L.latLngBounds([[riderCoords.lat, riderCoords.lng], ...points]), { padding: [35, 35], maxZoom: 16 });
      hasFitRef.current = true;
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      riderMarkerRef.current = null;
      hasFitRef.current = false;
    };
    // Markers for shop/customer are static for the life of a delivery; rider position updates below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move the rider marker as new GPS fixes arrive; recentre if the map started without a fix.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !riderMarkerRef.current || !isValid(riderCoords)) return;
    riderMarkerRef.current.setLatLng([riderCoords.lat, riderCoords.lng]);
    if (!hasFitRef.current) {
      map.setView([riderCoords.lat, riderCoords.lng], 15);
      hasFitRef.current = true;
    }
  }, [riderCoords.lat, riderCoords.lng]);

  return (
    <div className={`relative ${className}`}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />
      <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-xs px-2 py-1 rounded-md text-[10px] font-bold text-slate-700 shadow-xs z-10">
        Live location
      </div>
    </div>
  );
};
