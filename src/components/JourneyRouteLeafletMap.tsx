import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Eye, EyeOff, Globe, Map as MapIcon, Grid2x2 } from 'lucide-react';
import {
  useIndiaBoundaries,
  useIndiaDistricts,
  useIndiaRailNetwork,
  useOsmTracks
} from '../hooks/useIndiaBoundaries';
import { ObsidianMapLayerButton, ObsidianMapZoomHud } from './ObsidianMapHud';
import { animatePolylineDraw, fitBoundsSmooth } from '../lib/leafletEffects';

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
  hoveredStationCode?: string | null;
  onInspectStation?: (code: string) => void;
  onInspectTrain?: (trainNumber: string) => void;
}

interface StateGeoProps {
  state_name?: string;
  state_code?: string;
  primary_zones?: string[];
  station_count?: number;
}

interface DistrictGeoProps {
  district_name?: string;
  state_name?: string;
}

interface RailLinkGeoProps {
  combined_trains?: number;
}

export const JourneyRouteLeafletMap: React.FC<JourneyRouteLeafletMapProps> = ({
  pathData,
  loading,
  hoveredStationCode = null,
  onInspectStation,
  onInspectTrain
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const skippedLayerRef = useRef<L.LayerGroup | null>(null);
  const hoverLayerRef = useRef<L.LayerGroup | null>(null);
  const bordersLayerRef = useRef<L.GeoJSON | null>(null);
  const districtsLayerRef = useRef<L.GeoJSON | null>(null);
  const railNetworkLayerRef = useRef<L.GeoJSON | null>(null);
  const osmTracksLayerRef = useRef<L.GeoJSON | null>(null);
  const osmTilesRef = useRef<L.TileLayer | null>(null);
  const satTilesRef = useRef<L.TileLayer | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);

  const indiaBoundaries = useIndiaBoundaries();
  const [basemap, setBasemap] = useState<'india_vector' | 'osm' | 'satellite'>('india_vector');
  const [showIndiaBorders, setShowIndiaBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(false);
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const [showIndiaRailNetwork, setShowIndiaRailNetwork] = useState(false);
  const indiaRailNetwork = useIndiaRailNetwork(showIndiaRailNetwork);
  const [showOsmTracks, setShowOsmTracks] = useState(true);
  const osmTracks = useOsmTracks(showOsmTracks);
  const [showSkippedMarkers, setShowSkippedMarkers] = useState(false);

  // Initialize India-locked Leaflet vector canvas once (zero third-party watermark tiles)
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
      zoomControl: false,
      scrollWheelZoom: true,
      preferCanvas: false
    });

    map.createPane('indiaLandPane');
    map.getPane('indiaLandPane')!.style.zIndex = '340';
    map.createPane('districtsPane');
    map.getPane('districtsPane')!.style.zIndex = '360';
    map.createPane('railNetPane');
    map.getPane('railNetPane')!.style.zIndex = '385';
    map.createPane('osmTracksPane');
    map.getPane('osmTracksPane')!.style.zIndex = '392';

    const routeGroup = L.layerGroup().addTo(map);
    const skippedGroup = L.layerGroup().addTo(map);
    const hoverGroup = L.layerGroup().addTo(map);
    routeLayerRef.current = routeGroup;
    skippedLayerRef.current = skippedGroup;
    hoverLayerRef.current = hoverGroup;
    osmTilesRef.current = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    });
    satTilesRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
        maxZoom: 18
      }
    );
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

  // Switch Vector / OSM Street / Esri Satellite basemaps
  useEffect(() => {
    const map = mapInstanceRef.current;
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

  // Render & toggle detailed 36-State & UT India landmass + administrative borders GeoJSON overlay
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (bordersLayerRef.current) {
      if (map.hasLayer(bordersLayerRef.current)) map.removeLayer(bordersLayerRef.current);
      bordersLayerRef.current = null;
    }

    if (!showIndiaBorders || !indiaBoundaries) return;

    const isTileBase = basemap === 'satellite' || basemap === 'osm';
    const geoLayer = L.geoJSON(indiaBoundaries as unknown as GeoJSON.GeoJsonObject, {
      pane: 'indiaLandPane',
      style: {
        color: basemap === 'satellite' ? '#ffd600' : basemap === 'osm' ? '#0049ff' : '#64748b',
        weight: isTileBase ? 1.5 : 1.15,
        opacity: isTileBase ? 0.9 : 0.72,
        fillColor: '#ffffff',
        fillOpacity: isTileBase ? 0.04 : 0.96
      },
      onEachFeature: (feature, layer) => {
        const p = feature?.properties as StateGeoProps | undefined;
        if (!p) return;
        const zoneText = p.primary_zones?.length ? ` · Zones: ${p.primary_zones.join(', ')}` : '';
        layer.bindTooltip(
          `${p.state_name ?? ''} (${p.state_code ?? ''})${zoneText} · ${p.station_count || 0} stations`,
          { sticky: true, direction: 'auto', opacity: 0.92 }
        );
        layer.on({
          mouseover: (e: L.LeafletMouseEvent) => {
            const target = e.target as L.Path;
            target.setStyle({ weight: 2.0, color: '#0049ff', fillColor: '#eef4ff', fillOpacity: 0.96 });
          },
          mouseout: (e: L.LeafletMouseEvent) => {
            geoLayer.resetStyle(e.target as L.Path);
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
  }, [indiaBoundaries, showIndiaBorders, basemap]);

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
    const distLayer = L.geoJSON(indiaDistricts as unknown as GeoJSON.GeoJsonObject, {
      pane: 'districtsPane',
      style: () => ({
        renderer,
        color: '#64748b',
        weight: 0.65,
        opacity: 0.45,
        dashArray: '2, 2',
        fillColor: '#dbeafe',
        fillOpacity: 0.16
      }),
      onEachFeature: (feature, layer) => {
        const p = feature?.properties as DistrictGeoProps | undefined;
        if (!p) return;
        layer.bindTooltip(`${p.district_name ?? 'District'}, ${p.state_name ?? ''}`, {
          sticky: true,
          direction: 'top',
          opacity: 0.92
        });
        layer.on({
          mouseover: (e: L.LeafletMouseEvent) => {
            (e.target as L.Path).setStyle({ weight: 1.4, color: '#0049ff', fillOpacity: 0.25 });
          },
          mouseout: (e: L.LeafletMouseEvent) => {
            distLayer.resetStyle(e.target as L.Path);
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
  }, [indiaDistricts, showDistrictBorders]);

  // Render & toggle India-only timetable-reconstructed railway corridor network (physical_track_verified: false)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (railNetworkLayerRef.current) {
      if (map.hasLayer(railNetworkLayerRef.current)) map.removeLayer(railNetworkLayerRef.current);
      railNetworkLayerRef.current = null;
    }

    if (!showIndiaRailNetwork || !indiaRailNetwork?.features?.length) return;

    const renderer = L.canvas({ pane: 'railNetPane', padding: 0.4 });
    const railLayer = L.geoJSON(indiaRailNetwork as unknown as GeoJSON.GeoJsonObject, {
      pane: 'railNetPane',
      interactive: false,
      style: (feature) => {
        const props = feature?.properties as RailLinkGeoProps | undefined;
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
  }, [indiaRailNetwork, showIndiaRailNetwork]);

  // Render & toggle OpenStreetMap Mainline Physical Track Centerlines (ODbL, physical_track_verified: true)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (osmTracksLayerRef.current) {
      if (map.hasLayer(osmTracksLayerRef.current)) map.removeLayer(osmTracksLayerRef.current);
      osmTracksLayerRef.current = null;
    }

    if (!showOsmTracks || !osmTracks?.features?.length) return;

    const renderer = L.canvas({ pane: 'osmTracksPane', padding: 0.4 });
    const trackLayer = L.geoJSON(osmTracks as unknown as GeoJSON.GeoJsonObject, {
      pane: 'osmTracksPane',
      interactive: false,
      style: () => ({
        renderer,
        color: '#38bdf8',
        weight: 1.0,
        opacity: 0.55
      })
    });
    trackLayer.addTo(map);
    osmTracksLayerRef.current = trackLayer;

    return () => {
      if (osmTracksLayerRef.current && map.hasLayer(osmTracksLayerRef.current)) {
        map.removeLayer(osmTracksLayerRef.current);
      }
    };
  }, [osmTracks, showOsmTracks]);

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
    const legColors = ['#0049ff', '#059669'];

    pathData.legs.forEach((leg, legIdx) => {
      const color = legColors[legIdx % legColors.length];

      if (leg.path_coordinates.length >= 2) {
        L.polyline(leg.path_coordinates, {
          color: '#ffffff',
          weight: 7,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeGroup);

        // Timetable-reconstructed station-to-station corridor path (not physical track centerline)
        const mainLine = L.polyline(leg.path_coordinates, {
          color,
          weight: 4,
          opacity: 1,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(routeGroup);

        animatePolylineDraw(mainLine, 650);

        mainLine.bindTooltip(
          `<div style="font-family: 'JetBrains Mono', monospace; font-size: 11px;">
            <strong>${leg.train_number}</strong> ${leg.train_name}<br/>
            ${leg.from_code} → ${leg.to_code} · ${leg.vertex_count} station nodes
          </div>`,
          { sticky: true }
        );

        leg.path_coordinates.forEach((pt) => allLatLngs.push(pt));
      }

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
          return;
        }

        const fillColor = isJourneyOrigin
          ? '#15803d'
          : isJourneyDest
          ? '#b91c1c'
          : isTransferNode
          ? '#d97706'
          : '#ffffff';

        const strokeColor = isJourneyOrigin || isJourneyDest || isTransferNode ? '#ffffff' : color;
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
          <div style="font-family: 'Inter', sans-serif; min-width: 195px; font-size: 12px; color: #0f172a;">
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #0049ff; font-weight: 600;">
              ${st.code} · ${roleLabel}
            </div>
            <div style="font-weight: 600; margin-top: 2px; color: #0f172a;">${st.name}</div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #475569; margin-top: 4px;">
              Arr: ${st.arr || '--'} · Dep: ${st.dep || '--'}${st.halt !== null ? ` · Halt ${st.halt}m` : ''}
            </div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #64748b; margin-top: 3px;">
              ${st.latitude.toFixed(5)}°N, ${st.longitude.toFixed(5)}°E · Day +${st.day}
            </div>
          </div>
        `;
        marker.bindPopup(popupHtml);

        if (isJourneyOrigin || isJourneyDest || isTransferNode) {
          marker.bindTooltip(`${st.code} · ${st.name}`, {
            permanent: true,
            direction: isJourneyDest ? 'bottom' : 'top',
            offset: isJourneyDest ? [0, 10] : [0, -10],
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

      if (showSkippedMarkers && leg.skipped_stations.length > 0) {
        leg.skipped_stations.forEach((sk) => {
          const skMarker = L.circleMarker([sk.latitude, sk.longitude], {
            radius: 3,
            fillColor: '#131419',
            color: '#64748b',
            weight: 1.5,
            fillOpacity: 0.9
          }).addTo(skippedGroup);

          skMarker.bindTooltip(`${sk.code} ${sk.name} — Skipped (${sk.section})`, {
            direction: 'top',
            offset: [0, -4]
          });
        });
      }
    });

    if (allLatLngs.length > 0) {
      const bounds = L.latLngBounds(allLatLngs);
      boundsRef.current = bounds;
      fitBoundsSmooth(map, bounds, { padding: [44, 44], maxZoom: 11 });
    }
  }, [pathData, showSkippedMarkers, onInspectStation]);

  // Highlight hovered station stop from timetable row
  useEffect(() => {
    const hoverGroup = hoverLayerRef.current;
    if (!hoverGroup) return;
    hoverGroup.clearLayers();
    if (!hoveredStationCode || !pathData) return;

    const targetUpper = hoveredStationCode.toUpperCase();
    for (const leg of pathData.legs) {
      const match = leg.stops.find(
        (s) => s.code.toUpperCase() === targetUpper && s.latitude !== null && s.longitude !== null
      );
      if (match && match.latitude !== null && match.longitude !== null) {
        L.circleMarker([match.latitude, match.longitude], {
          radius: 11,
          color: '#0049ff',
          weight: 2.2,
          dashArray: '4, 3',
          fillColor: '#0049ff',
          fillOpacity: 0.22
        }).addTo(hoverGroup);
        break;
      }
    }
  }, [hoveredStationCode, pathData]);

  const totalVertices = pathData?.legs.reduce((sum, l) => sum + l.vertex_count, 0) ?? 0;
  const totalStops = pathData?.legs.reduce((sum, l) => sum + l.stops.length, 0) ?? 0;
  const totalSkipped = pathData?.legs.reduce((sum, l) => sum + l.skipped_stations.length, 0) ?? 0;

  return (
    <div className="rg-surface-secondary rounded-2xl overflow-hidden">
      {/* Map Header & Layer Controls */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {pathData ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="font-semibold text-[#0049ff]">
                  {pathData.mode === 'DIRECT'
                    ? `${pathData.legs[0].train_number} ${pathData.legs[0].train_name}`
                    : `1-Transfer via ${pathData.transfer_station?.code}: ${pathData.legs[0].train_number} + ${pathData.legs[1].train_number}`}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-600">
                  {totalVertices} corridor vertices · {totalStops} scheduled halts
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                <span>Timetable-reconstructed path ({pathData.legs.map((l) => l.geometry_source).join(' + ')})</span>
                <span aria-hidden="true">·</span>
                <span>Click marker for IST time · Double-click to open Station Master</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-600">
              Select any direct train or 1-transfer interchange below to plot its timetable-reconstructed station-to-station path on Leaflet.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {pathData && pathData.mode === 'DIRECT' && onInspectTrain && (
            <button
              type="button"
              onClick={() => onInspectTrain(pathData.legs[0].train_number)}
              className="px-2.5 py-1.5 text-[11px] font-medium bg-slate-50 text-slate-800 border border-slate-200 rounded-lg hover:border-blue-200 hover:text-[#0049ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full Timetable
            </button>
          )}
          <ObsidianMapLayerButton active={showIndiaBorders} onClick={() => setShowIndiaBorders((v) => !v)}>
            <MapIcon className="w-3.5 h-3.5" />
            States (36)
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton active={showDistrictBorders} onClick={() => setShowDistrictBorders((v) => !v)}>
            <Grid2x2 className="w-3.5 h-3.5" />
            Districts (737)
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton active={showIndiaRailNetwork} onClick={() => setShowIndiaRailNetwork((v) => !v)}>
            <Layers className="w-3.5 h-3.5" />
            Network Links
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton active={showOsmTracks} onClick={() => setShowOsmTracks((v) => !v)}>
            <Layers className={`w-3.5 h-3.5 ${showOsmTracks ? 'text-white' : 'text-[#0049ff]'}`} />
            OSM Tracks
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton
            active={basemap === 'osm'}
            onClick={() => setBasemap((b) => (b === 'osm' ? 'india_vector' : 'osm'))}
          >
            <Globe className="w-3.5 h-3.5" />
            Streets
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton
            active={basemap === 'satellite'}
            accent
            onClick={() => setBasemap((b) => (b === 'satellite' ? 'india_vector' : 'satellite'))}
          >
            <Globe className="w-3.5 h-3.5" />
            Satellite
          </ObsidianMapLayerButton>
          <ObsidianMapLayerButton
            active={showSkippedMarkers}
            accent
            disabled={totalSkipped === 0}
            onClick={() => setShowSkippedMarkers((v) => !v)}
          >
            {showSkippedMarkers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Skipped ({totalSkipped})
          </ObsidianMapLayerButton>
        </div>
      </div>

      {/* Leaflet Canvas Viewport */}
      <div className="relative h-[430px] w-full bg-[#f8fafc]">
        <div ref={mapContainerRef} className="h-full w-full z-0" />
        <ObsidianMapZoomHud
          onZoomIn={() => mapInstanceRef.current?.zoomIn()}
          onZoomOut={() => mapInstanceRef.current?.zoomOut()}
          onReset={() => {
            if (mapInstanceRef.current && boundsRef.current) {
              fitBoundsSmooth(mapInstanceRef.current, boundsRef.current, { padding: [44, 44], maxZoom: 11 });
            } else if (mapInstanceRef.current) {
              fitBoundsSmooth(
                mapInstanceRef.current,
                L.latLngBounds([6.5, 67.8], [37.2, 97.6]),
                { padding: [14, 14], maxZoom: 6 }
              );
            }
          }}
          resetLabel="Fit route to view"
        />
        {loading && (
          <div className="absolute inset-0 z-10 bg-[#f4f6fb] backdrop-blur-sm flex items-center justify-center text-xs font-medium text-slate-700">
            Tracing timetable-reconstructed station corridor...
          </div>
        )}
      </div>

      {/* Compact Legend Footer */}
      <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#0049ff] inline-block" /> Leg 1 Path (Timetable Links)
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#059669] inline-block" /> Leg 2 Path
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803d] inline-block" /> Boarding Origin
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#b91c1c] inline-block" /> Alighting Destination
          </span>
          {pathData?.mode === 'TRANSFER' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#d97706] inline-block" /> Transfer Junction
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white border-2 border-[#0049ff] inline-block" /> Scheduled Halt
          </span>
          {showOsmTracks && (
            <span className="inline-flex items-center gap-1.5 text-blue-700">
              <span className="w-3 h-0.5 bg-sky-400 inline-block" /> OSM Mainline Track (ODbL)
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          {showOsmTracks
            ? 'WGS84 · OSM physical mainline geometry (ODbL) + timetable corridor links'
            : 'WGS84 · Timetable-reconstructed station links (physical_track_verified: false)'}
        </span>
      </div>
    </div>
  );
};
