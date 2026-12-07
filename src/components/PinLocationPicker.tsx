import React, { useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Navigation } from 'lucide-react';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const QUICK_HUBS = [
  { label: 'Cairo', lat: 30.0444, lng: 31.2357 },
  { label: 'Alexandria', lat: 31.2001, lng: 29.9187 },
  { label: 'Dubai', lat: 25.2048, lng: 55.2708 },
  { label: 'Amman', lat: 31.9539, lng: 35.9106 },
  { label: 'Riyadh', lat: 24.7136, lng: 46.6753 },
  { label: 'London', lat: 51.5072, lng: -0.1276 },
];

const MapPanSync: React.FC<{ lat: number; lng: number; panNonce: number }> = ({
  lat,
  lng,
  panNonce,
}) => {
  const map = useMap();
  useEffect(() => {
    if (!map || panNonce === 0) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng, panNonce]);
  return null;
};

interface PinLocationPickerProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  isDark?: boolean;
  label?: string;
  helperText?: string;
  profilePin?: { lat: number; lng: number; label?: string };
  heightClass?: string;
}

export const PinLocationPicker: React.FC<PinLocationPickerProps> = ({
  lat,
  lng,
  onChange,
  isDark = false,
  label = 'Map Pin Location',
  helperText = 'Click anywhere on the map, drag the gold pin marker, or use GPS to set exact coordinates.',
  profilePin,
  heightClass = 'h-56',
}) => {
  const [gpsStatus, setGpsStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const [panNonce, setPanNonce] = useState(0);

  const safeLat = Number.isFinite(lat) ? lat : 30.0444;
  const safeLng = Number.isFinite(lng) ? lng : 31.2357;

  const commitCoords = (nextLat: number, nextLng: number, shouldPan = false) => {
    const roundedLat = Number(Math.max(-85, Math.min(85, nextLat)).toFixed(6));
    const roundedLng = Number(Math.max(-180, Math.min(180, nextLng)).toFixed(6));
    onChange(roundedLat, roundedLng);
    if (shouldPan) {
      setPanNonce((n) => n + 1);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setGpsStatus('Detecting current GPS position...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        commitCoords(pos.coords.latitude, pos.coords.longitude, true);
        setGpsStatus('Pin updated to your current GPS coordinates.');
      },
      () => {
        setLocating(false);
        setGpsStatus('Location permission denied or unavailable. Click the map or enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleMapClick = (e: MapMouseEvent) => {
    const pos = e.detail.latLng;
    if (!pos) return;
    commitCoords(pos.lat, pos.lng, false);
    setGpsStatus('Pin placed at clicked map coordinates.');
  };

  const handleMarkerDragEnd: NonNullable<
    React.ComponentProps<typeof AdvancedMarker>['onDragEnd']
  > = (e) => {
    if (!e.latLng) return;
    commitCoords(e.latLng.lat(), e.latLng.lng(), false);
    setGpsStatus('Pin dragged to new coordinates.');
  };

  return (
    <div className="rounded-xl border border-[#C5A45E]/40 bg-white dark:bg-[#1B1B1B] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#9E7B32] dark:text-[#DFBE76]" />
            <span>{label}</span>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">{helperText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profilePin && (
            <button
              type="button"
              onClick={() => {
                commitCoords(profilePin.lat, profilePin.lng, true);
                setGpsStatus('Pin matched to your Profile location.');
              }}
              className="h-8 px-2.5 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[#9E7B32]"
            >
              <Navigation className="w-3 h-3 text-[#9E7B32] dark:text-[#DFBE76]" />
              Use Profile Pin
            </button>
          )}
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locating}
            className="h-8 px-3 rounded-lg bg-[#9E7B32] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526] disabled:opacity-60"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {locating ? 'Locating...' : 'Use My GPS'}
          </button>
        </div>
      </div>

      {/* Interactive Map Picker */}
      {MAPS_API_KEY ? (
        <div
          className={`w-full ${heightClass} rounded-xl overflow-hidden border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#242424]`}
        >
          <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: safeLat, lng: safeLng }}
              defaultZoom={11}
              gestureHandling="greedy"
              colorScheme={isDark ? 'DARK' : 'LIGHT'}
              disableDefaultUI={false}
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={handleMapClick}
              style={{ width: '100%', height: '100%' }}
            >
              <MapPanSync lat={safeLat} lng={safeLng} panNonce={panNonce} />
              <AdvancedMarker
                position={{ lat: safeLat, lng: safeLng }}
                draggable
                onDragEnd={handleMarkerDragEnd}
              >
                <div className="px-2.5 py-1 rounded-xl bg-[#9E7B32] text-white border-2 border-white shadow-lg flex items-center gap-1 cursor-grab active:cursor-grabbing">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[10px] font-mono-num font-semibold whitespace-nowrap">
                    {safeLat.toFixed(4)}, {safeLng.toFixed(4)}
                  </span>
                </div>
              </AdvancedMarker>
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#242424] p-3 space-y-2">
          <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
            Interactive map canvas activates when <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> is configured. Select a quick hub or adjust coordinates below:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_HUBS.map((hub) => (
              <button
                key={hub.label}
                type="button"
                onClick={() => {
                  commitCoords(hub.lat, hub.lng, true);
                  setGpsStatus(`Pin set to ${hub.label} hub.`);
                }}
                className="px-2.5 py-1 rounded-lg border border-[#C5A45E]/40 bg-white dark:bg-[#1B1B1B] text-[11px] font-medium hover:border-[#9E7B32]"
              >
                {hub.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Precision Latitude & Longitude Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
            Latitude
          </label>
          <input
            type="number"
            step="0.000001"
            min={-85}
            max={85}
            value={safeLat}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (Number.isFinite(val)) commitCoords(val, safeLng, true);
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[#FAF6EC]/60 dark:bg-[#232323] text-xs font-mono-num"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
            Longitude
          </label>
          <input
            type="number"
            step="0.000001"
            min={-180}
            max={180}
            value={safeLng}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (Number.isFinite(val)) commitCoords(safeLat, val, true);
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[#FAF6EC]/60 dark:bg-[#232323] text-xs font-mono-num"
          />
        </div>
      </div>

      {gpsStatus && (
        <div className="text-[11px] font-medium text-[#8A6924] dark:text-[#E7C87E]">
          {gpsStatus}
        </div>
      )}
    </div>
  );
};
