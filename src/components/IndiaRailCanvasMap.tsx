import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  Map as MapIcon,
  Grid2x2,
  Layers,
  Globe
} from 'lucide-react';
import type { GeoPointTuple, RouteStopEnriched } from '../types/railway';
import {
  useIndiaBoundaries,
  useIndiaDistricts,
  useIndiaRailNetwork,
  useOsmTracks
} from '../hooks/useIndiaBoundaries';
import { ObsidianMapLayerButton, ObsidianMapZoomHud } from './ObsidianMapHud';
import { fitBoundsSmooth } from '../lib/leafletEffects';

interface IndiaRailCanvasMapProps {
  points: GeoPointTuple[];
  selectedZone?: string;
  selectedState?: string;
  highlightAnomalies?: boolean;
  selectedStationCode?: string | null;
  hoveredStationCode?: string | null;
  routeStops?: RouteStopEnriched[];
  proximityCenter?: { lat: number; lng: number; radiusKm: number } | null;
  onSelectStation?: (code: string) => void;
  onMapClickCoordinate?: (lat: number, lng: number) => void;
  height?: number;
}

interface StateFeatureProps {
  state_name?: string;
  state_code?: string;
  primary_zones?: string[];
}

interface DistrictFeatureProps {
  district_name?: string;
  state_name?: string;
}

interface RailNetworkFeatureProps {
  combined_trains?: number;
}

const ZONE_COLORS: Record<string, string> = {
  NR: '#1d4ed8',
  WR: '#0f766e',
  CR: '#b45309',
  SR: '#047857',
  ER: '#6d28d9',
  SCR: '#0369a1',
  NCR: '#2563eb',
  ECR: '#7c3aed',
  NWR: '#c2410c',
  WCR: '#0e7490',
  SER: '#4338ca',
  SECR: '#0d9488',
  SWR: '#15803d',
  NER: '#4f46e5',
  NFR: '#be123c',
  ECoR: '#0284c7',
  KR: '#166534',
  UNMAPPED: '#94a3b8'
};

const INDIA_BOUNDS = L.latLngBounds([6.5, 67.8], [37.2, 97.6]);

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const IndiaRailCanvasMap: React.FC<IndiaRailCanvasMapProps> = ({
  points,
  selectedZone = '',
  selectedState = '',
  highlightAnomalies = false,
  selectedStationCode = null,
  hoveredStationCode = null,
  routeStops,
  proximityCenter = null,
  onSelectStation,
  onMapClickCoordinate,
  height = 500
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const stationRendererRef = useRef<L.Canvas | null>(null);

  const osmTilesRef = useRef<L.TileLayer | null>(null);
  const satTilesRef = useRef<L.TileLayer | null>(null);
  const railNetworkLayerRef = useRef<L.GeoJSON | null>(null);
  const osmTracksLayerRef = useRef<L.GeoJSON | null>(null);

  const statesLayerRef = useRef<L.GeoJSON | null>(null);
  const districtsLayerRef = useRef<L.GeoJSON | null>(null);
  const stationsLayerRef = useRef<L.LayerGroup | null>(null);
  const selectedRingLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const proximityLayerRef = useRef<L.LayerGroup | null>(null);

  const onSelectStationRef = useRef(onSelectStation);
  const onMapClickCoordinateRef = useRef(onMapClickCoordinate);
  useEffect(() => {
    onSelectStationRef.current = onSelectStation;
    onMapClickCoordinateRef.current = onMapClickCoordinate;
  }, [onSelectStation, onMapClickCoordinate]);

  const [showStateBorders, setShowStateBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(true);
  const [showOsmTracks, setShowOsmTracks] = useState(true);
  const [showRailTracks, setShowRailTracks] = useState(false);
  const [basemap, setBasemap] = useState<'india_vector' | 'osm' | 'satellite'>('india_vector');
  const [zoomLevel, setZoomLevel] = useState<number>(5);
  const [hoveredRegion, setHoveredRegion] = useState<{ district?: string; state: string } | null>(null);

  const indiaStates = useIndiaBoundaries();
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const osmTracks = useOsmTracks(showOsmTracks);
  const indiaRailNetwork = useIndiaRailNetwork(showRailTracks);

  // 1. Initialize interactive Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [22.3, 79.2],
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
      maxBounds: L.latLngBounds([5.0, 65.8], [38.2, 99.0]),
      maxBoundsViscosity: 0.9,
      zoomControl: false,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      dragging: true,
      preferCanvas: true,
      wheelDebounceTime: 25,
      wheelPxPerZoomLevel: 90
    });

    map.createPane('districtsPane');
    map.getPane('districtsPane')!.style.zIndex = '350';
    map.createPane('statesPane');
    map.getPane('statesPane')!.style.zIndex = '340';
    map.createPane('railNetPane');
    map.getPane('railNetPane')!.style.zIndex = '385';
    map.createPane('stationsPane');
    map.getPane('stationsPane')!.style.zIndex = '420';
    map.createPane('routePane');
    map.getPane('routePane')!.style.zIndex = '460';

    const stationRenderer = L.canvas({ pane: 'stationsPane', padding: 0.5, tolerance: 6 });
    stationRendererRef.current = stationRenderer;

    const osmTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    });
    osmTilesRef.current = osmTiles;

    const satTiles = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
        maxZoom: 18
      }
    );
    satTilesRef.current = satTiles;

    stationsLayerRef.current = L.layerGroup().addTo(map);
    selectedRingLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    proximityLayerRef.current = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickCoordinateRef.current) {
        onMapClickCoordinateRef.current(
          Number(e.latlng.lat.toFixed(5)),
          Number(e.latlng.lng.toFixed(5))
        );
      }
    });

    map.fitBounds(INDIA_BOUNDS, { padding: [14, 14], animate: false });
    setZoomLevel(map.getZoom());

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    ro?.observe(container);

    const timer = setTimeout(() => map.invalidateSize({ animate: false }), 120);
    mapRef.current = map;

    return () => {
      clearTimeout(timer);
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      stationRendererRef.current = null;
      statesLayerRef.current = null;
      districtsLayerRef.current = null;
      railNetworkLayerRef.current = null;
      stationsLayerRef.current = null;
      selectedRingLayerRef.current = null;
      routeLayerRef.current = null;
      proximityLayerRef.current = null;
    };
  }, []);

  // 2. India Vector / OpenStreetMap / Satellite imagery switcher
  useEffect(() => {
    const map = mapRef.current;
    const osm = osmTilesRef.current;
    const sat = satTilesRef.current;
    if (!map || !osm || !sat) return;
    if (basemap === 'osm') {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(osm)) osm.addTo(map);
    } else if (basemap === 'satellite') {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (map.hasLayer(sat)) map.removeLayer(sat);
    }
  }, [basemap]);

  // 2b. India-only timetable-reconstructed railway corridor links (physical_track_verified: false)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (railNetworkLayerRef.current) {
      if (map.hasLayer(railNetworkLayerRef.current)) map.removeLayer(railNetworkLayerRef.current);
      railNetworkLayerRef.current = null;
    }

    if (!showRailTracks || !indiaRailNetwork?.features?.length) return;

    const renderer = L.canvas({ pane: 'railNetPane', padding: 0.4 });
    const railLayer = L.geoJSON(indiaRailNetwork as unknown as GeoJSON.GeoJsonObject, {
      pane: 'railNetPane',
      interactive: false,
      style: (feature) => {
        const props = feature?.properties as RailNetworkFeatureProps | undefined;
        const trains = Number(props?.combined_trains || 0);
        const isTrunk = trains >= 45;
        return {
          renderer,
          color: '#0049ff',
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
  }, [indiaRailNetwork, showRailTracks]);

  // 2c. Verified OpenStreetMap physical mainline rail centerlines (strictly inside India — zero sea/foreign shortcuts)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (osmTracksLayerRef.current) {
      if (map.hasLayer(osmTracksLayerRef.current)) map.removeLayer(osmTracksLayerRef.current);
      osmTracksLayerRef.current = null;
    }

    if (!showOsmTracks || !osmTracks?.features?.length) return;

    const renderer = L.canvas({ pane: 'railNetPane', padding: 0.4 });
    const trackLayer = L.geoJSON(osmTracks as unknown as GeoJSON.GeoJsonObject, {
      pane: 'railNetPane',
      interactive: false,
      style: {
        renderer,
        color: basemap === 'satellite' ? '#38bdf8' : '#1d4ed8',
        weight: basemap === 'satellite' ? 1.15 : 0.9,
        opacity: basemap === 'satellite' ? 0.85 : 0.58
      }
    });
    trackLayer.addTo(map);
    osmTracksLayerRef.current = trackLayer;

    return () => {
      if (osmTracksLayerRef.current && map.hasLayer(osmTracksLayerRef.current)) {
        map.removeLayer(osmTracksLayerRef.current);
      }
    };
  }, [osmTracks, showOsmTracks, basemap]);

  // 3. Render 737 Indian Districts GeoJSON borders
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (districtsLayerRef.current) {
      if (map.hasLayer(districtsLayerRef.current)) map.removeLayer(districtsLayerRef.current);
      districtsLayerRef.current = null;
    }

    if (!showDistrictBorders || !indiaDistricts?.features?.length) return;

    const normState = selectedState.trim().toLowerCase();

    const distLayer = L.geoJSON(indiaDistricts as unknown as GeoJSON.GeoJsonObject, {
      pane: 'districtsPane',
      style: (feature) => {
        const props = feature?.properties as DistrictFeatureProps | undefined;
        const stName = String(props?.state_name || '').toLowerCase();
        const matchesState =
          normState &&
          (stName === normState || stName.includes(normState) || normState.includes(stName));
        return {
          color: matchesState ? '#2563eb' : '#64748b',
          weight: matchesState ? 1.15 : 0.65,
          opacity: matchesState ? 0.78 : 0.48,
          dashArray: matchesState ? undefined : '2, 2',
          fillColor: matchesState ? '#93c5fd' : '#e2e8f0',
          fillOpacity: matchesState ? 0.14 : 0.03
        };
      },
      onEachFeature: (feature, layer) => {
        const p = feature?.properties as DistrictFeatureProps | undefined;
        if (!p) return;
        const dName = p.district_name || 'District';
        const sName = p.state_name || '';
        layer.bindTooltip(
          `<div style="font-size:11px;line-height:1.35;"><strong>${escapeHtml(dName)}</strong><div style="color:#64748b;font-size:10px;">${escapeHtml(sName)}</div></div>`,
          { sticky: true, direction: 'top', opacity: 0.94 }
        );
        layer.on({
          mouseover: (e: L.LeafletMouseEvent) => {
            (e.target as L.Path).setStyle({
              weight: 1.75,
              color: '#0049ff',
              opacity: 0.9,
              fillColor: '#bfdbfe',
              fillOpacity: 0.22
            });
            setHoveredRegion({ district: dName, state: sName });
          },
          mouseout: (e: L.LeafletMouseEvent) => {
            distLayer.resetStyle(e.target as L.Path);
            setHoveredRegion((prev) => (prev?.district === dName ? null : prev));
          }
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
  }, [indiaDistricts, showDistrictBorders, selectedState]);

  // 4. Render 36 Indian States & Union Territories borders
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (statesLayerRef.current) {
      if (map.hasLayer(statesLayerRef.current)) map.removeLayer(statesLayerRef.current);
      statesLayerRef.current = null;
    }

    if (!showStateBorders || !indiaStates?.features?.length) return;

    const normState = selectedState.trim().toLowerCase();
    let matchedStateBounds: L.LatLngBounds | null = null;

    const stateLayer = L.geoJSON(indiaStates as unknown as GeoJSON.GeoJsonObject, {
      pane: 'statesPane',
      interactive: !showDistrictBorders,
      style: (feature) => {
        const props = feature?.properties as StateFeatureProps | undefined;
        const stName = String(props?.state_name || '').toLowerCase();
        const isMatched =
          normState &&
          (stName === normState || stName.includes(normState) || normState.includes(stName));
        const isTileBase = basemap === 'satellite' || basemap === 'osm';
        return {
          color: isMatched
            ? '#0049ff'
            : basemap === 'satellite'
            ? '#ffd600'
            : basemap === 'osm'
            ? '#0049ff'
            : '#64748b',
          weight: isMatched ? 2.4 : isTileBase ? 1.4 : 1.15,
          opacity: isMatched ? 0.98 : isTileBase ? 0.88 : 0.72,
          fillColor: isMatched ? '#dbeafe' : '#ffffff',
          fillOpacity: isTileBase
            ? isMatched
              ? 0.14
              : 0.02
            : isMatched
            ? 0.88
            : showDistrictBorders
            ? 0.92
            : 0.98
        };
      },
      onEachFeature: (feature, layer) => {
        const p = feature?.properties as StateFeatureProps | undefined;
        if (!p) return;
        const stName = String(p.state_name || '');
        const isMatched =
          normState &&
          (stName.toLowerCase() === normState ||
            stName.toLowerCase().includes(normState) ||
            normState.includes(stName.toLowerCase()));
        if (isMatched && 'getBounds' in layer && typeof (layer as L.Polygon).getBounds === 'function') {
          matchedStateBounds = (layer as L.Polygon).getBounds();
        }
        if (!showDistrictBorders) {
          const zones = p.primary_zones?.length ? ` · ${p.primary_zones.join('/')}` : '';
          layer.bindTooltip(
            `<div style="font-size:11px;"><strong>${escapeHtml(stName)}</strong> (${escapeHtml(p.state_code || '')})${escapeHtml(zones)}</div>`,
            { sticky: true, direction: 'top', opacity: 0.94 }
          );
          layer.on({
            mouseover: (e: L.LeafletMouseEvent) => {
              (e.target as L.Path).setStyle({ weight: 2.2, color: '#0049ff', fillOpacity: 0.14 });
              setHoveredRegion({ state: stName });
            },
            mouseout: (e: L.LeafletMouseEvent) => {
              stateLayer.resetStyle(e.target as L.Path);
              setHoveredRegion((prev) => (!prev?.district && prev?.state === stName ? null : prev));
            }
          });
        }
      }
    });

    stateLayer.addTo(map);
    statesLayerRef.current = stateLayer;

    if (matchedStateBounds && (!routeStops || routeStops.length === 0)) {
      map.fitBounds(matchedStateBounds, { padding: [32, 32], maxZoom: 9, animate: true });
    }

    return () => {
      if (statesLayerRef.current && map.hasLayer(statesLayerRef.current)) {
        map.removeLayer(statesLayerRef.current);
      }
    };
  }, [indiaStates, showStateBorders, showDistrictBorders, selectedState, routeStops, basemap]);

  // 5. Render WGS84 Railway Stations on high-speed Canvas renderer
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = stationsLayerRef.current;
    const renderer = stationRendererRef.current;
    if (!map || !layerGroup || !renderer) return;

    layerGroup.clearLayers();
    if (!points || points.length === 0) return;

    const dimBackground = Boolean(routeStops && routeStops.length > 0);
    const normState = selectedState.trim().toLowerCase();

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      const [code, name, zone, stName, lat, lng, coordStatus, trainCount] = pt;
      if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) continue;

      const isAnomaly =
        coordStatus === 'DUPLICATE_COORDINATE_FLAGGED' || coordStatus === 'OUT_OF_INDIA_BOUNDS';
      const matchesZone = !selectedZone || zone === selectedZone;
      const matchesState = !normState || (stName || '').toLowerCase() === normState;

      let fillColor = ZONE_COLORS[zone] || ZONE_COLORS.UNMAPPED;
      let fillOpacity = zone === 'UNMAPPED' ? 0.55 : 0.86;
      let radius = trainCount >= 120 ? 4.2 : trainCount >= 40 ? 2.9 : 2.0;
      let stroke = false;
      let color = '#ffffff';
      let weight = 1;
      let interactive = true;

      if (dimBackground) {
        fillColor = '#94a3b8';
        fillOpacity = 0.28;
        radius = 1.6;
        interactive = false;
      } else if (highlightAnomalies) {
        if (isAnomaly) {
          fillColor = '#dc2626';
          fillOpacity = 0.92;
          radius = 5.5;
          stroke = true;
          color = '#ffffff';
          weight = 1.4;
        } else {
          fillColor = '#94a3b8';
          fillOpacity = 0.22;
          radius = 1.5;
          interactive = false;
        }
      } else if (!matchesZone || !matchesState) {
        fillColor = '#94a3b8';
        fillOpacity = 0.2;
        radius = 1.5;
        interactive = false;
      } else if (trainCount >= 120) {
        stroke = true;
        color = '#ffffff';
        weight = 1;
      }

      const marker = L.circleMarker([lat, lng], {
        pane: 'stationsPane',
        renderer,
        radius,
        fillColor,
        fillOpacity,
        stroke,
        color,
        weight,
        interactive
      });

      if (interactive) {
        marker.bindTooltip(
          `<div style="font-size:11px;line-height:1.35;">
            <div><strong style="font-family:monospace;color:#0049ff;">${escapeHtml(code)}</strong> <strong>${escapeHtml(name)}</strong></div>
            <div style="font-family:monospace;color:#475569;font-size:10px;">${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E</div>
            <div style="color:#64748b;font-size:10px;">Zone ${escapeHtml(zone || 'Unmapped')} · ${escapeHtml(stName || 'State unmapped')} · ${trainCount} trains</div>
          </div>`,
          { direction: 'top', offset: [0, -4], opacity: 0.96 }
        );
        marker.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          if (onSelectStationRef.current) {
            onSelectStationRef.current(code);
          }
        });
      }

      marker.addTo(layerGroup);
    }
  }, [points, selectedZone, selectedState, highlightAnomalies, routeStops]);

  // 6. Highlight selected & hovered station markers
  useEffect(() => {
    const map = mapRef.current;
    const ringGroup = selectedRingLayerRef.current;
    if (!map || !ringGroup) return;

    ringGroup.clearLayers();
    const targetCodes = [
      selectedStationCode ? { code: selectedStationCode, kind: 'selected' as const } : null,
      hoveredStationCode && hoveredStationCode !== selectedStationCode
        ? { code: hoveredStationCode, kind: 'hovered' as const }
        : null
    ].filter((x): x is { code: string; kind: 'selected' | 'hovered' } => Boolean(x));

    if (targetCodes.length === 0 || !points.length) return;

    targetCodes.forEach(({ code: targetCode, kind }) => {
      const match = points.find((p) => p[0] === targetCode);
      if (!match) return;
      const [code, name, zone, stName, lat, lng, , trainCount] = match;

      const halo = L.circleMarker([lat, lng], {
        pane: 'routePane',
        radius: kind === 'selected' ? 11 : 13,
        color: '#0049ff',
        weight: kind === 'selected' ? 2.5 : 2,
        dashArray: kind === 'hovered' ? '4, 3' : undefined,
        fillColor: kind === 'selected' ? '#3b82f6' : '#0049ff',
        fillOpacity: kind === 'selected' ? 0.22 : 0.16
      }).addTo(ringGroup);

      const core = L.circleMarker([lat, lng], {
        pane: 'routePane',
        radius: kind === 'selected' ? 6 : 5.5,
        color: '#ffffff',
        weight: 2,
        fillColor: kind === 'selected' ? '#0f172a' : '#0049ff',
        fillOpacity: 1
      }).addTo(ringGroup);

      core.bindTooltip(
        `<div style="font-size:11px;line-height:1.35;">
          <div><strong style="font-family:monospace;color:#0049ff;">${escapeHtml(code)}</strong> <strong>${escapeHtml(name)}</strong></div>
          <div style="color:#64748b;font-size:10px;">Zone ${escapeHtml(zone)} · ${escapeHtml(stName || 'State unmapped')} · ${trainCount} trains</div>
        </div>`,
        { direction: 'top', offset: [0, -8] }
      );
      halo.bringToFront();
      core.bringToFront();

      if (kind === 'selected' && !map.getBounds().pad(-0.08).contains([lat, lng])) {
        map.panTo([lat, lng], { animate: true, duration: 0.45 });
      }
    });
  }, [selectedStationCode, hoveredStationCode, points]);

  // 7. Proximity radius circle overlay
  useEffect(() => {
    const map = mapRef.current;
    const proxGroup = proximityLayerRef.current;
    if (!map || !proxGroup) return;

    proxGroup.clearLayers();
    if (!proximityCenter) return;

    const circle = L.circle([proximityCenter.lat, proximityCenter.lng], {
      pane: 'routePane',
      radius: proximityCenter.radiusKm * 1000,
      color: '#0049ff',
      weight: 1.8,
      dashArray: '5, 5',
      fillColor: '#3b82f6',
      fillOpacity: 0.12
    }).addTo(proxGroup);

    L.circleMarker([proximityCenter.lat, proximityCenter.lng], {
      pane: 'routePane',
      radius: 5,
      color: '#ffffff',
      weight: 2,
      fillColor: '#1d4ed8',
      fillOpacity: 1
    }).addTo(proxGroup);

    map.fitBounds(circle.getBounds(), { padding: [36, 36], maxZoom: 11, animate: true });
  }, [proximityCenter]);

  // 8. Train corridor route overlay
  const routeBoundsRef = useRef<L.LatLngBounds | null>(null);
  const geocodedRouteStops = React.useMemo(
    () =>
      (routeStops || []).filter(
        (s) =>
          typeof s.latitude === 'number' &&
          typeof s.longitude === 'number' &&
          Number.isFinite(s.latitude) &&
          Number.isFinite(s.longitude)
      ),
    [routeStops]
  );

  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeLayerRef.current;
    if (!map || !routeGroup) return;

    routeGroup.clearLayers();
    routeBoundsRef.current = null;
    if (geocodedRouteStops.length === 0) return;

    const latLngs: Array<[number, number]> = geocodedRouteStops.map((s) => [s.latitude!, s.longitude!]);

    if (latLngs.length > 1) {
      L.polyline(latLngs, {
        pane: 'routePane',
        color: '#ffffff',
        weight: 6,
        opacity: 0.92,
        lineJoin: 'round'
      }).addTo(routeGroup);

      L.polyline(latLngs, {
        pane: 'routePane',
        color: '#0049ff',
        weight: 3,
        opacity: 0.95,
        dashArray: '7, 5',
        lineJoin: 'round'
      }).addTo(routeGroup);
    }

    geocodedRouteStops.forEach((st, idx) => {
      const isOrigin = idx === 0;
      const isDest = idx === geocodedRouteStops.length - 1;
      const marker = L.circleMarker([st.latitude!, st.longitude!], {
        pane: 'routePane',
        radius: isOrigin || isDest ? 6.5 : 4.2,
        fillColor: isOrigin ? '#15803d' : isDest ? '#b91c1c' : '#1d4ed8',
        fillOpacity: 1,
        color: '#ffffff',
        weight: 2
      }).addTo(routeGroup);

      marker.bindTooltip(
        `<div style="font-size:11px;line-height:1.35;">
          <div><strong style="font-family:monospace;">${escapeHtml(st.code)}</strong> ${escapeHtml(st.name)}</div>
          <div style="font-family:monospace;color:#475569;font-size:10px;">Arr ${escapeHtml(st.arr || '--')} · Dep ${escapeHtml(st.dep || '--')}</div>
        </div>`,
        { direction: 'top', offset: [0, -6] }
      );
      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        if (onSelectStationRef.current) onSelectStationRef.current(st.code);
      });
    });

    const b = L.latLngBounds(latLngs);
    if (b.isValid()) {
      routeBoundsRef.current = b;
      map.invalidateSize({ animate: false });
      map.fitBounds(b, { padding: [44, 44], maxZoom: 11, animate: false });
      const refitTimer = setTimeout(() => {
        if (mapRef.current && routeBoundsRef.current?.isValid()) {
          mapRef.current.invalidateSize({ animate: false });
          mapRef.current.fitBounds(routeBoundsRef.current, { padding: [44, 44], maxZoom: 11, animate: false });
        }
      }, 150);
      return () => clearTimeout(refitTimer);
    }
  }, [geocodedRouteStops]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleResetView = () => {
    if (!mapRef.current) return;
    if (routeBoundsRef.current?.isValid()) {
      fitBoundsSmooth(mapRef.current, routeBoundsRef.current, { padding: [44, 44], maxZoom: 11 });
    } else {
      fitBoundsSmooth(mapRef.current, INDIA_BOUNDS, { padding: [14, 14], maxZoom: 6 });
    }
  };

  return (
    <div className="relative w-full bg-[#f8fafc] text-[#0f172a] border border-slate-200 rounded-2xl overflow-hidden select-none">
      {/* Top-Left Layer Toggle Toolbar */}
      <div className="absolute top-3 left-3 z-[500] flex flex-wrap items-center gap-1.5 max-w-[calc(100%-70px)]">
        <ObsidianMapLayerButton active={showStateBorders} onClick={() => setShowStateBorders((v) => !v)}>
          <MapIcon className="w-3.5 h-3.5" />
          States (36)
        </ObsidianMapLayerButton>

        <ObsidianMapLayerButton active={showDistrictBorders} onClick={() => setShowDistrictBorders((v) => !v)}>
          <Grid2x2 className="w-3.5 h-3.5" />
          Districts ({indiaDistricts?.features?.length ?? 737})
        </ObsidianMapLayerButton>

        <ObsidianMapLayerButton
          active={showOsmTracks}
          accent
          onClick={() => setShowOsmTracks((v) => !v)}
          title="Toggle verified OpenStreetMap physical mainline rail centerlines (strictly inside India)"
        >
          <Layers className="w-3.5 h-3.5" />
          OSM Tracks
        </ObsidianMapLayerButton>

        <ObsidianMapLayerButton
          active={showRailTracks}
          onClick={() => setShowRailTracks((v) => !v)}
          title="Toggle straight timetable-reconstructed crow-flies links (may cut across borders/sea for skipping trains)"
        >
          <Layers className="w-3.5 h-3.5" />
          Timetable Links
        </ObsidianMapLayerButton>

        <ObsidianMapLayerButton
          active={basemap === 'osm'}
          onClick={() => setBasemap((b) => (b === 'osm' ? 'india_vector' : 'osm'))}
          title="Toggle OpenStreetMap Street Map"
        >
          <Globe className="w-3.5 h-3.5" />
          OSM Streets
        </ObsidianMapLayerButton>

        <ObsidianMapLayerButton
          active={basemap === 'satellite'}
          accent
          onClick={() => setBasemap((b) => (b === 'satellite' ? 'india_vector' : 'satellite'))}
          title="Toggle Esri Satellite Imagery"
        >
          <Globe className="w-3.5 h-3.5" />
          Satellite
        </ObsidianMapLayerButton>

        {proximityCenter && (
          <div className="inline-flex items-center gap-1.5 bg-slate-50 backdrop-blur-md border border-blue-200 rounded-lg px-2.5 py-1.5 text-[11px] text-[#0049ff] font-mono tabular-nums shadow-xs">
            <Crosshair className="w-3.5 h-3.5 text-[#0049ff]" />
            <span>
              {proximityCenter.lat.toFixed(4)}°N, {proximityCenter.lng.toFixed(4)}°E ({proximityCenter.radiusKm} km)
            </span>
          </div>
        )}
      </div>

      {/* Unified Top-Right Zoom & Reset HUD */}
      <ObsidianMapZoomHud
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onReset={handleResetView}
        resetLabel="Reset view to full India"
      />

      {/* Interactive Leaflet Map Viewport */}
      <div ref={mapContainerRef} style={{ height }} className="w-full z-0" />

      {/* Bottom Live Readout Strip */}
      <div className="px-3 py-2 border-t border-slate-200/80 bg-[#f8fafc] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
          <span>India 36 States · {indiaDistricts?.features?.length ?? 737} Districts</span>
          <span aria-hidden="true">·</span>
          <span>{points.length.toLocaleString()} stations</span>
          <span aria-hidden="true">·</span>
          <span>Zoom Z{zoomLevel}</span>
          {hoveredRegion && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#0049ff] font-semibold">
                {hoveredRegion.district ? `${hoveredRegion.district}, ` : ''}
                {hoveredRegion.state}
              </span>
            </>
          )}
        </div>
        <span className="text-[11px] text-slate-500">
          {routeStops && routeStops.length > 0
            ? `${geocodedRouteStops.length}/${routeStops.length} stops · Timetable links (physical_track_verified: false)`
            : 'Timetable links only (physical_track_verified: false) · Click any station'}
        </span>
      </div>
    </div>
  );
};
