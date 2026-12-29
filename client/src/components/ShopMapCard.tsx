import React from 'react';
import { CheckCircle2, MapPin, Navigation, Radio, ShieldAlert } from 'lucide-react';
import type { GeoLocationData } from '../types';

interface ShopMapCardProps {
  shopCode: string;
  shopName: string;
  shopLocation?: GeoLocationData | null;
  checkInLocation?: GeoLocationData | null;
}

export const ShopMapCard: React.FC<ShopMapCardProps> = ({
  shopCode,
  shopName,
  shopLocation,
  checkInLocation,
}) => {
  const hasGoogleKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const lat = shopLocation?.lat ?? 13.0418;
  const lng = shopLocation?.lng ?? 80.2341;
  const radius = shopLocation?.geofenceRadiusMeters ?? 150;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {shopCode} • {shopName} — GPS Geofence Pin
            </h4>
            <p className="text-[11px] text-slate-500">
              {shopLocation?.formattedAddress || 'Coordinates & geofence verification'}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            hasGoogleKey
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
          }`}
        >
          <Radio className="h-3 w-3" />
          {hasGoogleKey ? 'Google Maps API Active' : 'Interactive GPS & Geofence Preview'}
        </span>
      </div>

      {/* Interactive Geofence Visual Canvas */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-gradient-to-br from-[#09090b] via-[#0d1216] to-[#0a1d17] md:col-span-2">
          {/* Grid lines */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, #3f3f46 1px, transparent 1px), linear-gradient(to bottom, #3f3f46 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          {/* Geofence circle */}
          <div className="relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-dashed border-emerald-400/70 bg-emerald-400/10">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/20 ring-1 ring-emerald-400/40">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-300 text-emerald-950 shadow-lg">
                <MapPin className="h-4 w-4" />
              </div>
            </div>
            <span className="absolute -bottom-5 rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-teal-300 ring-1 ring-teal-400/40">
              Geofence Radius: {radius}m
            </span>
          </div>

          {checkInLocation && (
            <div
              className={`absolute top-3 right-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shadow-sm ${
                checkInLocation.verifiedWithinShop
                  ? 'bg-emerald-950/90 text-emerald-200 ring-1 ring-emerald-400/50'
                  : 'bg-rose-950/90 text-rose-200 ring-1 ring-rose-400/50'
              }`}
            >
              {checkInLocation.verifiedWithinShop ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              )}
              <span>
                {checkInLocation.verifiedWithinShop
                  ? `Verified Inside (${checkInLocation.distanceMeters ?? 0}m)`
                  : `Outside Geofence (${checkInLocation.distanceMeters ?? '?'}m)`}
              </span>
            </div>
          )}

          <div className="absolute bottom-2.5 left-3 rounded-md bg-slate-950/75 px-2 py-1 font-mono text-[10px] text-slate-200">
            LAT {lat.toFixed(4)} • LNG {lng.toFixed(4)}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div className="space-y-2">
            <p className="font-bold text-slate-900">Google Location API Spec*</p>
            <div className="space-y-1 text-[11px] text-slate-600">
              <p>
                <strong>Place ID:</strong>{' '}
                <code className="rounded bg-white px-1 py-0.5 text-[10px] ring-1 ring-slate-200">
                  {shopLocation?.placeId || `ChIJ_APEX_${shopCode}`}
                </code>
              </p>
              <p>
                <strong>Geofence:</strong> {radius} meters
              </p>
              <p>
                <strong>Keys:</strong>{' '}
                <code className="text-[10px] text-blue-700">VITE_GOOGLE_MAPS_API_KEY</code>
              </p>
            </div>
          </div>

          <a
            href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>Open in Google Maps</span>
          </a>
        </div>
      </div>
    </div>
  );
};
