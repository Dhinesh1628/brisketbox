import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface RiderDeliveryMapProps {
  riderCoords: { lat: number; lng: number };
  shopCoords?: { lat: number; lng: number };
  customerCoords?: { lat: number; lng: number };
  shopName?: string;
  customerAddress?: string;
  className?: string;
}

export const RiderDeliveryMap: React.FC<RiderDeliveryMapProps> = ({
  riderCoords,
  shopCoords = { lat: 12.9784, lng: 77.6408 },
  customerCoords = { lat: 12.9698, lng: 77.6499 },
  shopName = 'BrisketBox Hub Station',
  customerAddress = 'Customer Destination',
  className = 'h-64 w-full rounded-2xl overflow-hidden'
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Fix default marker icon assets for Leaflet in Vite
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    });

    // Custom DivIcons for crisp delivery app visuals
    const riderIcon = L.divIcon({
      className: 'custom-rider-icon',
      html: `
        <div style="background-color: #0284c7; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 10px rgba(2, 132, 199, 0.6); border: 2px solid white;">
          <span style="font-size: 16px;">🛵</span>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const shopIcon = L.divIcon({
      className: 'custom-shop-icon',
      html: `
        <div style="background-color: #d11243; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 8px rgba(209, 18, 67, 0.5); border: 2px solid white;">
          <span style="font-size: 14px;">🥩</span>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const customerIcon = L.divIcon({
      className: 'custom-customer-icon',
      html: `
        <div style="background-color: #059669; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 8px rgba(5, 150, 105, 0.5); border: 2px solid white;">
          <span style="font-size: 14px;">📍</span>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    // Initialize Map instance
    const centerLat = (riderCoords.lat + customerCoords.lat) / 2;
    const centerLng = (riderCoords.lng + customerCoords.lng) / 2;

    const map = L.map(mapContainerRef.current, {
      center: [centerLat, centerLng],
      zoom: 14,
      zoomControl: false
    });
    mapInstanceRef.current = map;

    // Standard OpenStreetMap tiles (No API key needed)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    // Shop Marker
    L.marker([shopCoords.lat, shopCoords.lng], { icon: shopIcon })
      .addTo(map)
      .bindPopup(`<b>${shopName}</b><br/>Pickup Hub`);

    // Customer Marker
    L.marker([customerCoords.lat, customerCoords.lng], { icon: customerIcon })
      .addTo(map)
      .bindPopup(`<b>Customer Delivery</b><br/>${customerAddress}`);

    // Rider Marker
    const riderMarker = L.marker([riderCoords.lat, riderCoords.lng], { icon: riderIcon })
      .addTo(map)
      .bindPopup('<b>You (Rider Live)</b>');
    riderMarkerRef.current = riderMarker;

    // Route Polyline
    const routePoints: L.LatLngExpression[] = [
      [riderCoords.lat, riderCoords.lng],
      [shopCoords.lat, shopCoords.lng],
      [customerCoords.lat, customerCoords.lng]
    ];
    L.polyline(routePoints, {
      color: '#0284c7',
      weight: 3,
      dashArray: '6, 8',
      opacity: 0.85
    }).addTo(map);

    // Fit bounds nicely
    const bounds = L.latLngBounds([
      [riderCoords.lat, riderCoords.lng],
      [shopCoords.lat, shopCoords.lng],
      [customerCoords.lat, customerCoords.lng]
    ]);
    map.fitBounds(bounds, { padding: [35, 35] });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update rider marker position dynamically when GPS coordinates stream
  useEffect(() => {
    if (riderMarkerRef.current && riderCoords.lat && riderCoords.lng) {
      riderMarkerRef.current.setLatLng([riderCoords.lat, riderCoords.lng]);
    }
  }, [riderCoords.lat, riderCoords.lng]);

  return (
    <div className={`relative ${className}`}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />
      <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-xs px-2 py-1 rounded-md text-[10px] font-bold text-slate-700 shadow-xs z-10">
        OpenStreetMap Live
      </div>
    </div>
  );
};
