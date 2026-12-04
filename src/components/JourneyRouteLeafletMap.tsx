import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Eye, EyeOff, Maximize2, Map as MapIcon, Grid2x2 } from 'lucide-react';
import { useIndiaBoundaries, useIndiaDistricts } from '../hooks/useIndiaBoundaries';

export interface JourneyPathStop {
  seq: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  day: number;
  halt: number | null;
  zone: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  role: 'BOARDING' | 'ALIGHTING' | 'SCHEDULED_HALT';
}

export interface JourneyPathLeg {
  train_number: string;
  train_name: string;
  train_type: string;
  train_status: string;
  from_code: string;
  to_code: string;
  geometry_source: string;
  vertex_count: number;
  path_coordinates: Array<[number, number]>;
  stops: JourneyPathStop[];
  skipped_stations: Array<{
    code: string;
    name: string;
    section: string;
    confidence: string;
    latitude: number;
    longitude: number;
  }>;
}

export interface JourneyPathPayload {
  mode: 'DIRECT' | 'TRANSFER';
  transfer_station: {
    code: string;
    name: string;
    latitude: number | null;
    longitude: number | null;
  } | null;
  legs: JourneyPathLeg[];
}

interface JourneyRouteLeafletMapProps {
  pathData: JourneyPathPayload | null;
  loading: boolean;
  onInspectStation?: (code: string) => void;
  onInspectTrain?: (trainNumber: string) => void;
}

export const JourneyRouteLeafletMap: React.FC<JourneyRouteLeafletMapProps> = ({
  pathData,
  loading,
  onInspectStation,
  onInspectTrain
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const skippedLayerRef = useRef<L.LayerGroup | null>(null);
  const bordersLayerRef = useRef<L.GeoJSON | null>(null);
  const districtsLayerRef = useRef<L.GeoJSON | null>(null);
  const railTilesRef = useRef<L.TileLayer | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);

  const indiaBoundaries = useIndiaBoundaries();
  const [showIndiaBorders, setShowIndiaBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(false);
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const [showOpenRailwayOverlay, setShowOpenRailwayOverlay] = useState(true);
  const [showSkippedMarkers, setShowSkippedMarkers] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.5, 79.0],
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true
    });

    // Crisp CartoDB Positron basemap for clean railway engineering legibility
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);

    // OpenRailwayMap physical railway track network overlay (toggleable)
    const ormLayer = L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenRailwayMap',
      maxZoom: 18,
      opacity: 0.65
    });
    ormLayer.addTo(map);
    railTilesRef.current = ormLayer;

    const routeGroup = L.layerGroup().addTo(map);
    const skippedGroup = L.layerGroup().addTo(map);
    routeLayerRef.current = routeGroup;
    skippedLayerRef.current = skippedGroup;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      skippedLayerRef.current = null;
      bordersLayerRef.current = null;
      railTilesRef.current = null;
    };
  }, []);

  // Render & toggle detailed 36-State & UT India administrative borders GeoJSON overlay
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (bordersLayerRef.current) {
      if (map.hasLayer(bordersLayerRef.current)) map.removeLayer(bordersLayerRef.current);
      bordersLayerRef.current = null;
    }

    if (!showIndiaBorders || !indiaBoundaries) return;

    const geoLayer = L.geoJSON(indiaBoundaries as any, {
      style: {
        color: '#334155',
        weight: 1.35,
        opacity: 0.72,
        fillColor: '#cbd5e1',
        fillOpacity: 0.06
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature?.properties;
        if (!p) return;
        const zoneText = p.primary_zones?.length ? ` · Zones: ${p.primary_zones.join(', ')}` : '';
        layer.bindTooltip(
          `${p.state_name} (${p.state_code})${zoneText} · ${p.station_count || 0} stations`,
          { sticky: true, direction: 'auto', opacity: 0.92 }
        );
        layer.on({
          mouseover: (e: any) => {
            e.target.setStyle({ weight: 2.1, color: '#1d4ed8', fillOpacity: 0.14 });
          },
          mouseout: (e: any) => {
            geoLayer.resetStyle(e.target);
          }
        });
      }
    });
    geoLayer.addTo(map);
    geoLayer.bringToBack();
    bordersLayerRef.current = geoLayer;

    return () => {
      if (bordersLayerRef.current && map.hasLayer(bordersLayerRef.current)) {
        map.removeLayer(bordersLayerRef.current);
      }
    };
  }, [indiaBoundaries, showIndiaBorders]);

  // Render & toggle 737 Indian Districts GeoJSON overlay
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (districtsLayerRef.current) {
      if (map.hasLayer(districtsLayerRef.current)) map.removeLayer(districtsLayerRef.current);
      districtsLayerRef.current = null;
    }

    if (!showDistrictBorders || !indiaDistricts?.features?.length) return;

    const renderer = L.canvas({ padding: 0.4 });
    const distLayer = L.geoJSON(indiaDistricts as any, {
      style: {
        renderer,
        color: '#64748b',
        weight: 0.7,
        opacity: 0.55,
        dashArray: '2, 2',
        fillColor: '#e2e8f0',
        fillOpacity: 0.03
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature?.properties;
        if (!p) return;
        layer.bindTooltip(`${p.district_name}, ${p.state_name}`, { sticky: true, direction: 'top', opacity: 0.92 });
        layer.on({
          mouseover: (e: any) => e.target.setStyle({ weight: 1.6, color: '#1d4ed8', fillOpacity: 0.16 }),
          mouseout: (e: any) => distLayer.resetStyle(e.target)
        });
      }
    });
    distLayer.addTo(map);
    distLayer.bringToBack();
    districtsLayerRef.current = distLayer;

    return () => {
      if (districtsLayerRef.current && map.hasLayer(districtsLayerRef.current)) {
        map.removeLayer(districtsLayerRef.current);
      }
    };
  }, [indiaDistricts, showDistrictBorders]);

  // Toggle OpenRailwayMap physical track overlay
  useEffect(() => {
    const map = mapInstanceRef.current;
    const orm = railTilesRef.current;
    if (!map || !orm) return;
    if (showOpenRailwayOverlay) {
      if (!map.hasLayer(orm)) orm.addTo(map);
    } else {
      if (map.hasLayer(orm)) map.removeLayer(orm);
    }
  }, [showOpenRailwayOverlay]);

  // Render active journey path, stops, transfer hub, and skipped stations
  useEffect(() => {
    const map = mapInstanceRef.current;
    const routeGroup = routeLayerRef.current;
    const skippedGroup = skippedLayerRef.current;
    if (!map || !routeGroup || !skippedGroup) return;

    routeGroup.clearLayers();
    skippedGroup.clearLayers();
    boundsRef.current = null;

    if (!pathData || pathData.legs.length === 0) return;

    const allLatLngs: L.LatLngExpression[] = [];
    const legColors = ['#1d4ed8', '#0f766e']; // Leg 1 Royal Blue, Leg 2 Deep Teal

    pathData.legs.forEach((leg, legIdx) => {
      const color = legColors[legIdx % legColors.length];

      if (leg.path_coordinates.length >= 2) {
        // Subtle white casing underneath for crisp contrast over OpenRailwayMap tracks
        L.polyline(leg.path_coordinates, {
          color: '#ffffff',
          weight: 6.5,
          opacity: 0.9,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeGroup);

        // Actual multi-vertex rail corridor polyline
        const mainLine = L.polyline(leg.path_coordinates, {
          color,
          weight: 3.5,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeGroup);

        mainLine.bindTooltip(
          `<div style="font-family: 'JetBrains Mono', monospace; font-size: 11px;">
            <strong>${leg.train_number}</strong> ${leg.train_name}<br/>
            ${leg.from_code} → ${leg.to_code} · ${leg.vertex_count} corridor vertices
          </div>`,
          { sticky: true }
        );

        leg.path_coordinates.forEach((pt) => allLatLngs.push(pt));
      }

      // Draw scheduled stop markers along this leg
      leg.stops.forEach((st, idx) => {
        if (st.latitude === null || st.longitude === null) return;
        const pos: [number, number] = [st.latitude, st.longitude];
        allLatLngs.push(pos);

        const isJourneyOrigin = legIdx === 0 && idx === 0;
        const isJourneyDest = legIdx === pathData.legs.length - 1 && idx === leg.stops.length - 1;
        const isTransferNode =
          pathData.mode === 'TRANSFER' &&
          pathData.transfer_station &&
          st.code.toUpperCase() === pathData.transfer_station.code.toUpperCase();

        if (isTransferNode && legIdx === 1 && idx === 0) {
          // Avoid duplicate marker on the transfer junction
          return;
        }

        const fillColor = isJourneyOrigin
          ? '#15803d'
          : isJourneyDest
          ? '#b91c1c'
          : isTransferNode
          ? '#d97706'
          : '#ffffff';

        const strokeColor = isJourneyOrigin
          ? '#ffffff'
          : isJourneyDest
          ? '#ffffff'
          : isTransferNode
          ? '#ffffff'
          : color;

        const radius = isJourneyOrigin || isJourneyDest || isTransferNode ? 7.5 : 4.5;

        const marker = L.circleMarker(pos, {
          radius,
          fillColor,
          color: strokeColor,
          weight: isJourneyOrigin || isJourneyDest || isTransferNode ? 2.5 : 2,
          fillOpacity: 1
        }).addTo(routeGroup);

        const roleLabel = isJourneyOrigin
          ? 'Origin Boarding'
          : isJourneyDest
          ? 'Final Destination'
          : isTransferNode
          ? 'Transfer Junction'
          : `Scheduled Halt #${st.seq}`;

        const popupHtml = `
          <div style="font-family: 'DM Sans', sans-serif; min-width: 190px; font-size: 12px; color: #0f172a;">
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #1d4ed8; font-weight: 600;">
              ${st.code} · ${roleLabel}
            </div>
            <div style="font-weight: 600; margin-top: 2px;">${st.name}</div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #475569; margin-top: 4px;">
              Arr: ${st.arr || '--'} · Dep: ${st.dep || '--'}${st.halt !== null ? ` · Halt ${st.halt}m` : ''}
            </div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #64748b; margin-top: 3px;">
              ${st.latitude.toFixed(5)}°N, ${st.longitude.toFixed(5)}°E · Day +${st.day}
            </div>
          </div>
        `;
        marker.bindPopup(popupHtml);

        // Permanent crisp label for origin, destination, and transfer hub
        if (isJourneyOrigin || isJourneyDest || isTransferNode) {
          marker.bindTooltip(`${st.code} · ${st.name}`, {
            permanent: true,
            direction: 'top',
            offset: [0, -8],
            className: 'railgrid-leaflet-label'
          });
        } else {
          marker.bindTooltip(`${st.code} ${st.name} (${st.arr || st.dep || '--'})`, {
            direction: 'top',
            offset: [0, -6]
          });
        }

        if (onInspectStation) {
          marker.on('dblclick', () => onInspectStation(st.code));
        }
      });

      // Optionally render corridor-inferred skipped stations along the path
      if (showSkippedMarkers && leg.skipped_stations.length > 0) {
        leg.skipped_stations.forEach((sk) => {
          const skMarker = L.circleMarker([sk.latitude, sk.longitude], {
            radius: 3,
            fillColor: '#f8fafc',
            color: '#64748b',
            weight: 1.5,
            fillOpacity: 0.9
          }).addTo(skippedGroup);

          skMarker.bindTooltip(
            `${sk.code} ${sk.name} — Skipped (${sk.section})`,
            { direction: 'top', offset: [0, -4] }
          );
        });
      }
    });

    if (allLatLngs.length > 0) {
      const bounds = L.latLngBounds(allLatLngs);
      boundsRef.current = bounds;
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 11 });
    }
  }, [pathData, showSkippedMarkers, onInspectStation]);

  const totalVertices = pathData?.legs.reduce((sum, l) => sum + l.vertex_count, 0) ?? 0;
  const totalStops = pathData?.legs.reduce((sum, l) => sum + l.stops.length, 0) ?? 0;
  const totalSkipped = pathData?.legs.reduce((sum, l) => sum + l.skipped_stations.length, 0) ?? 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Map Header & Layer Controls */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {pathData ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="font-semibold text-blue-700">
                  {pathData.mode === 'DIRECT'
                    ? `${pathData.legs[0].train_number} ${pathData.legs[0].train_name}`
                    : `1-Transfer via ${pathData.transfer_station?.code}: ${pathData.legs[0].train_number} + ${pathData.legs[1].train_number}`}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">
                  {totalVertices} corridor vertices · {totalStops} stops
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                <span>Geometry: {pathData.legs.map((l) => l.geometry_source).join(' + ')}</span>
                <span aria-hidden="true">·</span>
                <span>Click any station marker for IST schedule · Double-click to open Station Master</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">
              Select any direct train or 1-transfer interchange below to render its actual rail corridor on Leaflet.
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pathData && pathData.mode === 'DIRECT' && onInspectTrain && (
            <button
              type="button"
              onClick={() => onInspectTrain(pathData.legs[0].train_number)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:border-blue-600 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Full Timetable
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowIndiaBorders((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showIndiaBorders
                ? 'bg-blue-50 border-blue-300 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            States (36)
          </button>
          <button
            type="button"
            onClick={() => setShowDistrictBorders((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showDistrictBorders
                ? 'bg-blue-50 border-blue-300 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            Districts (737)
          </button>
          <button
            type="button"
            onClick={() => setShowOpenRailwayOverlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showOpenRailwayOverlay
                ? 'bg-blue-50 border-blue-300 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Rail Tracks Layer
          </button>
          <button
            type="button"
            disabled={totalSkipped === 0}
            onClick={() => setShowSkippedMarkers((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
              showSkippedMarkers
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showSkippedMarkers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Skipped ({totalSkipped})
          </button>
          <button
            type="button"
            onClick={() => {
              if (mapInstanceRef.current && boundsRef.current) {
                mapInstanceRef.current.fitBounds(boundsRef.current, { padding: [44, 44], maxZoom: 11 });
              }
            }}
            aria-label="Fit route to view"
            className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Leaflet Canvas Viewport */}
      <div className="relative h-[430px] w-full bg-slate-100">
        <div ref={mapContainerRef} className="h-full w-full z-0" />
        {loading && (
          <div className="absolute inset-0 z-10 bg-white/70 backdrop-blur-[1px] flex items-center justify-center text-xs font-medium text-slate-700">
            Tracing verified rail corridor geometry...
          </div>
        )}
      </div>

      {/* Compact Legend Footer */}
      <div className="px-4 py-2 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-700 inline-block" /> Leg 1 Rail Corridor
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-700 inline-block" /> Leg 2 Rail Corridor
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 inline-block" /> Boarding Origin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-700 inline-block" /> Alighting Destination
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" /> Transfer Junction
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white border-2 border-blue-700 inline-block" /> Scheduled Halt
          </span>
        </div>
        <span className="font-mono text-slate-500">WGS84 · India 36 State/UT Borders · Leaflet + OpenRailwayMap</span>
      </div>
    </div>
  );
};
