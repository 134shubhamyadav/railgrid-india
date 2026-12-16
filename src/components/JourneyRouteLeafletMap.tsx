import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Eye, EyeOff, Maximize2, Map as MapIcon, Grid2x2 } from 'lucide-react';
import {
  useIndiaBoundaries,
  useIndiaDistricts,
  useIndiaRailNetwork
} from '../hooks/useIndiaBoundaries';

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
  const railNetworkLayerRef = useRef<L.GeoJSON | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);

  const indiaBoundaries = useIndiaBoundaries();
  const [showIndiaBorders, setShowIndiaBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(false);
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const [showIndiaRailNetwork, setShowIndiaRailNetwork] = useState(true);
  const indiaRailNetwork = useIndiaRailNetwork(showIndiaRailNetwork);
  const [showSkippedMarkers, setShowSkippedMarkers] = useState(false);

  // Initialize India-locked Leaflet vector canvas once (zero third-party watermarks or outside-India rail clutter)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const indiaBounds = L.latLngBounds([5.5, 66.5], [37.8, 98.5]);
    const map = L.map(mapContainerRef.current, {
      center: [22.3, 79.2],
      zoom: 5,
      minZoom: 4,
      maxZoom: 14,
      maxBounds: indiaBounds,
      maxBoundsViscosity: 0.9,
      zoomControl: true,
      scrollWheelZoom: true,
      preferCanvas: true
    });

    map.createPane('indiaLandPane');
    map.getPane('indiaLandPane')!.style.zIndex = '340';
    map.createPane('districtsPane');
    map.getPane('districtsPane')!.style.zIndex = '360';
    map.createPane('railNetPane');
    map.getPane('railNetPane')!.style.zIndex = '385';

    const routeGroup = L.layerGroup().addTo(map);
    const skippedGroup = L.layerGroup().addTo(map);
    routeLayerRef.current = routeGroup;
    skippedLayerRef.current = skippedGroup;
    mapInstanceRef.current = map;

    map.fitBounds(L.latLngBounds([6.5, 67.8], [37.2, 97.6]), { padding: [14, 14], animate: false });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      skippedLayerRef.current = null;
      bordersLayerRef.current = null;
      railNetworkLayerRef.current = null;
    };
  }, []);

  // Render & toggle detailed 36-State & UT India landmass + administrative borders GeoJSON overlay
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (bordersLayerRef.current) {
      if (map.hasLayer(bordersLayerRef.current)) map.removeLayer(bordersLayerRef.current);
      bordersLayerRef.current = null;
    }

    if (!showIndiaBorders || !indiaBoundaries) return;

    const geoLayer = L.geoJSON(indiaBoundaries as any, {
      pane: 'indiaLandPane',
      style: {
        color: '#5a6175',
        weight: 1.25,
        opacity: 0.85,
        fillColor: '#131620',
        fillOpacity: 0.94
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
            e.target.setStyle({ weight: 2.0, color: '#e3c28d', fillColor: '#1b1f2d', fillOpacity: 0.96 });
          },
          mouseout: (e: any) => {
            geoLayer.resetStyle(e.target);
          }
        });
      }
    });
    geoLayer.addTo(map);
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
      pane: 'districtsPane',
      style: {
        renderer,
        color: '#64748b',
        weight: 0.65,
        opacity: 0.45,
        dashArray: '2, 2',
        fillColor: '#1a1e2b',
        fillOpacity: 0.18
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature?.properties;
        if (!p) return;
        layer.bindTooltip(`${p.district_name}, ${p.state_name}`, { sticky: true, direction: 'top', opacity: 0.92 });
        layer.on({
          mouseover: (e: any) => e.target.setStyle({ weight: 1.4, color: '#e3c28d', fillOpacity: 0.25 }),
          mouseout: (e: any) => distLayer.resetStyle(e.target)
        });
      }
    });
    distLayer.addTo(map);
    districtsLayerRef.current = distLayer;

    return () => {
      if (districtsLayerRef.current && map.hasLayer(districtsLayerRef.current)) {
        map.removeLayer(districtsLayerRef.current);
      }
    };
  }, [indiaDistricts, showDistrictBorders]);

  // Render & toggle India-only verified railway corridor network (18,288 links inside India)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (railNetworkLayerRef.current) {
      if (map.hasLayer(railNetworkLayerRef.current)) map.removeLayer(railNetworkLayerRef.current);
      railNetworkLayerRef.current = null;
    }

    if (!showIndiaRailNetwork || !indiaRailNetwork?.features?.length) return;

    const renderer = L.canvas({ pane: 'railNetPane', padding: 0.4 });
    const railLayer = L.geoJSON(indiaRailNetwork as any, {
      pane: 'railNetPane',
      interactive: false,
      style: (feature: any) => {
        const trains = Number(feature?.properties?.combined_trains || 0);
        const isTrunk = trains >= 45;
        return {
          renderer,
          color: '#e3c28d',
          weight: isTrunk ? 1.15 : 0.65,
          opacity: isTrunk ? 0.36 : 0.16
        };
      }
    });
    railLayer.addTo(map);
    railNetworkLayerRef.current = railLayer;

    return () => {
      if (railNetworkLayerRef.current && map.hasLayer(railNetworkLayerRef.current)) {
        map.removeLayer(railNetworkLayerRef.current);
      }
    };
  }, [indiaRailNetwork, showIndiaRailNetwork]);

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
    const legColors = ['#e3c28d', '#34d399']; // Leg 1 Royal Blue, Leg 2 Deep Teal

    pathData.legs.forEach((leg, legIdx) => {
      const color = legColors[legIdx % legColors.length];

      if (leg.path_coordinates.length >= 2) {
        // Subtle white casing underneath for crisp contrast over India rail network lines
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
          <div style="font-family: 'DM Sans', sans-serif; min-width: 190px; font-size: 12px; color: #f5f3ef;">
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #e3c28d; font-weight: 600;">
              ${st.code} · ${roleLabel}
            </div>
            <div style="font-weight: 600; margin-top: 2px;">${st.name}</div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: rgba(245,243,239,0.68); margin-top: 4px;">
              Arr: ${st.arr || '--'} · Dep: ${st.dep || '--'}${st.halt !== null ? ` · Halt ${st.halt}m` : ''}
            </div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; color: rgba(245,243,239,0.52); margin-top: 3px;">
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
            fillColor: '#131419',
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
    <div className="hg-glass-flat rounded-2xl overflow-hidden">
      {/* Map Header & Layer Controls */}
      <div className="px-4 py-3 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {pathData ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="font-semibold text-[#e3c28d]">
                  {pathData.mode === 'DIRECT'
                    ? `${pathData.legs[0].train_number} ${pathData.legs[0].train_name}`
                    : `1-Transfer via ${pathData.transfer_station?.code}: ${pathData.legs[0].train_number} + ${pathData.legs[1].train_number}`}
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#f5f3ef]/50">
                  {totalVertices} corridor vertices · {totalStops} stops
                </span>
              </div>
              <div className="text-[11px] text-[#f5f3ef]/50 mt-0.5 flex flex-wrap items-center gap-2">
                <span>Geometry: {pathData.legs.map((l) => l.geometry_source).join(' + ')}</span>
                <span aria-hidden="true">·</span>
                <span>Click any station marker for IST schedule · Double-click to open Station Master</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-[#f5f3ef]/50">
              Select any direct train or 1-transfer interchange below to render its actual rail corridor on Leaflet.
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pathData && pathData.mode === 'DIRECT' && onInspectTrain && (
            <button
              type="button"
              onClick={() => onInspectTrain(pathData.legs[0].train_number)}
              className="px-2.5 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/78 hover:border-[#e3c28d]/60 hover:text-[#e3c28d] transition-colors whitespace-nowrap shrink-0"
            >
              Full Timetable
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowIndiaBorders((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showIndiaBorders
                ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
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
                ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            Districts (737)
          </button>
          <button
            type="button"
            onClick={() => setShowIndiaRailNetwork((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showIndiaRailNetwork
                ? 'bg-[#e3c28d]/[0.12] border-[#e3c28d]/45 text-[#e3c28d]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            India Rail Network
          </button>
          <button
            type="button"
            disabled={totalSkipped === 0}
            onClick={() => setShowSkippedMarkers((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
              showSkippedMarkers
                ? 'bg-[#e3c28d] border-[#e3c28d] text-[#17161a]'
                : 'bg-[#131419] border-white/[0.12] text-[#f5f3ef]/78 hover:bg-white/[0.03]'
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
            className="p-1.5 bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md text-[#f5f3ef]/62 hover:bg-white/[0.03]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Leaflet Canvas Viewport */}
      <div className="relative h-[430px] w-full bg-white/[0.06]">
        <div ref={mapContainerRef} className="h-full w-full z-0" />
        {loading && (
          <div className="absolute inset-0 z-10 bg-[#08080a]/75 backdrop-blur-sm flex items-center justify-center text-xs font-medium text-[#f5f3ef]/78">
            Tracing verified rail corridor geometry...
          </div>
        )}
      </div>

      {/* Compact Legend Footer */}
      <div className="px-4 py-2 border-t border-white/[0.10] bg-white/[0.035] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#f5f3ef]/62">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#e3c28d] inline-block" /> Leg 1 Rail Corridor
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-400 inline-block" /> Leg 2 Rail Corridor
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Boarding Origin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#f08a6b] inline-block" /> Alighting Destination
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#e3c28d] inline-block" /> Transfer Junction
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#131419] border-2 border-[#e3c28d] inline-block" /> Scheduled Halt
          </span>
        </div>
        <span className="font-mono text-[#f5f3ef]/50">WGS84 · India 36 State/UT Borders · 18,288 India Rail Links</span>
      </div>
    </div>
  );
};
