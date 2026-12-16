import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  RefreshCw,
  Layers,
  Eye,
  EyeOff,
  ExternalLink,
  Clock,
  Radio,
  Map as MapIcon,
  Grid2x2,
  List,
  Copy,
  Check
} from 'lucide-react';
import { toast } from 'sonner';
import { formatMinutes } from '../types/railway';
import {
  useIndiaBoundaries,
  useIndiaDistricts,
  useIndiaRailNetwork
} from '../hooks/useIndiaBoundaries';
import { ObsidianMapLayerButton, ObsidianMapZoomHud } from './ObsidianMapHud';
import { animatePolylineDraw, fitBoundsSmooth } from '../lib/leafletEffects';
import { LiveTelemetryCards } from './LiveTelemetryCards';
import { OperatingDaysStrip } from './OperatingDaysStrip';
import { SurfacePrimary, SurfaceSecondary } from './ui/card';
import { StatusBanner } from './ui/status-banner';

interface LiveStopState {
  idx: number;
  code: string;
  name: string;
  arr: string | null;
  dep: string | null;
  day: number;
  halt: number | null;
  latitude: number | null;
  longitude: number | null;
  state: 'PASSED' | 'CURRENT' | 'NEXT' | 'UPCOMING';
}

interface LiveTrackResponse {
  tracking_mode: 'LIVE_API_TRACKING' | 'SCHEDULED_ESTIMATE';
  is_live_telemetry?: boolean;
  telemetry_mode?: string;
  simulation_notice?: string | null;
  start_day_offset: number;
  train: {
    train_number: string;
    train_name: string;
    train_type: string;
    train_status: string;
    origin_code: string;
    origin_name: string;
    destination_code: string;
    destination_name: string;
    total_distance_km: number | null;
    total_travel_mins: number | null;
    operating_days: string[];
    operating_days_status?: string | null;
    frequency_hint?: string | null;
    schedule_completeness?: string | null;
    verification_status: string;
  };
  position: {
    ist: {
      iso_ist: string;
      date_ist: string;
      time_ist: string;
      minutes_since_midnight: number;
    };
    phase: 'NOT_YET_DEPARTED' | 'AT_HALT' | 'IN_TRANSIT' | 'COMPLETED' | 'TIMETABLE_UNAVAILABLE';
    progress_percent: number;
    segment_progress_percent: number;
    current_coordinate: [number, number] | null;
    split_vertex_index: number;
    last_stop: LiveStopState | null;
    next_stop: LiveStopState | null;
    eta_next_stop_mins: number | null;
    nearest_passing_node: {
      code: string;
      name: string;
      status: string;
      pass: string | null;
    } | null;
    stop_states: LiveStopState[];
  };
  live_api: {
    provider_configured: boolean;
    provider_live: boolean;
    delay_mins: number;
    status_message: string | null;
    current_station_code: string | null;
    current_station_name: string | null;
    provider_host: string | null;
    updated_at: string | null;
    error: string | null;
  };
  ntes_verify_url: string;
  rail_path: {
    geometry_source: string;
    vertex_count: number;
    path_coordinates: Array<[number, number]>;
    stops: Array<{
      seq: number;
      code: string;
      name: string;
      arr: string | null;
      dep: string | null;
      day: number;
      halt: number | null;
      latitude: number | null;
      longitude: number | null;
    }>;
    passing_stations: Array<{
      code: string;
      name: string;
      section: string;
      confidence: string;
      latitude: number;
      longitude: number;
    }>;
  };
}

interface GpsSnapResponse {
  mode: 'ONBOARD_PASSENGER_GPS';
  ist_time: string;
  raw_gps: { latitude: number; longitude: number; accuracy_meters: number | null };
  snapped_coordinate: [number, number];
  snapped_vertex_index: number;
  off_track_km: number;
  on_corridor: boolean;
  off_corridor_notice: string | null;
  progress_percent: number;
  gps_speed_kmh: number | null;
  nearest_corridor_station: {
    code: string;
    name: string;
    status: string;
    distance_km: number;
  } | null;
  prev_scheduled_halt: { code: string; name: string; dep: string | null } | null;
  next_scheduled_halt: { code: string; name: string; arr: string | null } | null;
  distance_to_next_halt_km: number | null;
  schedule_variance_mins: number | null;
}

interface LiveTrackerViewProps {
  initialTrainNumber?: string | null;
  onInspectStation: (code: string) => void;
  onInspectTrain: (trainNumber: string) => void;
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

const QUICK_TRACK_TRAINS = [
  { num: '12951', label: '12951 Tejas Rajdhani' },
  { num: '22436', label: '22436 Vande Bharat' },
  { num: '20901', label: '20901 MMCT-GNC VB' },
  { num: '27575', label: '27575 VB Sleeper' },
  { num: '90011', label: '90011 Mumbai WR Local' },
  { num: '37211', label: '37211 Kolkata ER Local' },
  { num: '99801', label: '99801 Pune-LNL Local' }
];

function getFormattedIstClock(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(new Date());
  } catch {
    const d = new Date(Date.now() + 330 * 60 * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
  }
}

function formatPhaseLabel(phase: LiveTrackResponse['position']['phase']): string {
  switch (phase) {
    case 'NOT_YET_DEPARTED':
      return 'Not Yet Departed';
    case 'AT_HALT':
      return 'At Scheduled Halt';
    case 'IN_TRANSIT':
      return 'In Transit (Scheduled)';
    case 'COMPLETED':
      return 'Journey Completed';
    default:
      return 'Timetable Unavailable';
  }
}

export const LiveTrackerView: React.FC<LiveTrackerViewProps> = ({
  initialTrainNumber,
  onInspectStation,
  onInspectTrain
}) => {
  const [inputTrain, setInputTrain] = useState(initialTrainNumber || '');
  const [activeTrainNumber, setActiveTrainNumber] = useState(initialTrainNumber || '');
  const [startDay, setStartDay] = useState<0 | 1 | 2>(0);
  const [istClock, setIstClock] = useState<string>(getFormattedIstClock());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveData, setLiveData] = useState<LiveTrackResponse | null>(null);

  // Mode 2: On-board Device GPS state
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsData, setGpsData] = useState<GpsSnapResponse | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Leaflet map refs & layers
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const corridorLayerRef = useRef<L.LayerGroup | null>(null);
  const passingLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const hoverLayerRef = useRef<L.LayerGroup | null>(null);
  const bordersLayerRef = useRef<L.GeoJSON | null>(null);
  const districtsLayerRef = useRef<L.GeoJSON | null>(null);
  const railNetworkLayerRef = useRef<L.GeoJSON | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);
  const hasFittedTrainRef = useRef<string | null>(null);

  const indiaBoundaries = useIndiaBoundaries();
  const [showIndiaBorders, setShowIndiaBorders] = useState(true);
  const [showDistrictBorders, setShowDistrictBorders] = useState(false);
  const indiaDistricts = useIndiaDistricts(showDistrictBorders);
  const [showRailTiles, setShowRailTiles] = useState(true);
  const indiaRailNetwork = useIndiaRailNetwork(showRailTiles);
  const [showPassingNodes, setShowPassingNodes] = useState(false);
  const [hoveredStationCode, setHoveredStationCode] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'all' | 'map' | 'timeline'>('all');
  const [copiedTrain, setCopiedTrain] = useState<string | null>(null);

  useEffect(() => {
    if (initialTrainNumber) {
      setInputTrain(initialTrainNumber);
      setActiveTrainNumber(initialTrainNumber);
    }
  }, [initialTrainNumber]);

  useEffect(() => {
    const timer = setInterval(() => {
      setIstClock(getFormattedIstClock());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchLiveStatus = useCallback(async (tNum: string, dayOffset: number, silent = false) => {
    const clean = tNum.trim();
    if (!clean) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/${encodeURIComponent(clean)}?startDay=${dayOffset}`);
      const json = (await res.json()) as LiveTrackResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || `Unable to load tracking data for train ${clean}.`);
        setLiveData(null);
      } else {
        setLiveData(json);
      }
    } catch {
      setError('Unable to reach train tracking service.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeTrainNumber.trim()) {
      setLiveData(null);
      setError(null);
      return;
    }
    fetchLiveStatus(activeTrainNumber, startDay, false);
    const interval = setInterval(() => {
      fetchLiveStatus(activeTrainNumber, startDay, true);
    }, 20000);
    return () => clearInterval(interval);
  }, [activeTrainNumber, startDay, fetchLiveStatus]);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsStatusText(null);
  }, []);

  useEffect(() => {
    setGpsData(null);
    setGpsError(null);
    stopGpsWatch();
    return () => {
      stopGpsWatch();
    };
  }, [activeTrainNumber, startDay, stopGpsWatch]);

  const startGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser Geolocation API is not supported on this device.');
      return;
    }
    setGpsError(null);
    setGpsActive(true);
    setGpsStatusText('Acquiring satellite GPS lock...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        setGpsStatusText(`GPS lock active (±${Math.round(accuracy || 0)} m)`);
        try {
          const res = await fetch('/api/live/gps-snap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              trainNumber: activeTrainNumber,
              latitude,
              longitude,
              accuracyMeters: accuracy,
              speedMps: speed,
              startDay
            })
          });
          const json = (await res.json()) as GpsSnapResponse & { error?: string };
          if (!res.ok) {
            setGpsError(json.error || 'Could not snap GPS position to corridor.');
          } else {
            setGpsError(null);
            setGpsData(json);
          }
        } catch {
          setGpsError('Failed to send GPS fix to corridor-snapping endpoint.');
        }
      },
      (geoErr) => {
        const msg =
          geoErr.code === 1
            ? 'Location permission denied. Allow browser location access to use On-Board Device GPS mode.'
            : geoErr.code === 2
              ? 'GPS position unavailable from device hardware.'
              : 'GPS fix request timed out.';
        setGpsError(msg);
        stopGpsWatch();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000
      }
    );
  };

  // Initialize India-locked Leaflet vector canvas once (zero third-party watermark tiles)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const indiaBounds = L.latLngBounds([5.5, 66.5], [37.8, 98.5]);
    const map = L.map(container, {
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

    corridorLayerRef.current = L.layerGroup().addTo(map);
    passingLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    hoverLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.fitBounds(L.latLngBounds([6.5, 67.8], [37.2, 97.6]), { padding: [14, 14], animate: false });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    ro?.observe(container);

    const initTimer = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);

    return () => {
      clearTimeout(initTimer);
      ro?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      corridorLayerRef.current = null;
      passingLayerRef.current = null;
      gpsLayerRef.current = null;
      hoverLayerRef.current = null;
      bordersLayerRef.current = null;
      railNetworkLayerRef.current = null;
    };
  }, []);

  // Render 36 States & Union Territories
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (bordersLayerRef.current) {
      if (map.hasLayer(bordersLayerRef.current)) map.removeLayer(bordersLayerRef.current);
      bordersLayerRef.current = null;
    }

    if (!showIndiaBorders || !indiaBoundaries) return;

    const geoLayer = L.geoJSON(indiaBoundaries as unknown as GeoJSON.GeoJsonObject, {
      pane: 'indiaLandPane',
      style: {
        color: '#5a6175',
        weight: 1.25,
        opacity: 0.85,
        fillColor: '#131620',
        fillOpacity: 0.94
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
            (e.target as L.Path).setStyle({ weight: 2.0, color: '#e3c28d', fillColor: '#1b1f2d', fillOpacity: 0.96 });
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
  }, [indiaBoundaries, showIndiaBorders]);

  // Render 737 Districts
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
        fillColor: '#1a1e2b',
        fillOpacity: 0.18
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
            (e.target as L.Path).setStyle({ weight: 1.4, color: '#e3c28d', fillOpacity: 0.25 });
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

  // Render India-only timetable-reconstructed railway network links
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (railNetworkLayerRef.current) {
      if (map.hasLayer(railNetworkLayerRef.current)) map.removeLayer(railNetworkLayerRef.current);
      railNetworkLayerRef.current = null;
    }

    if (!showRailTiles || !indiaRailNetwork?.features?.length) return;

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
  }, [indiaRailNetwork, showRailTiles]);

  // Render corridor, stops, passing nodes, and active position marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    const corridorGroup = corridorLayerRef.current;
    const passingGroup = passingLayerRef.current;
    if (!map || !corridorGroup || !passingGroup) return;

    corridorGroup.clearLayers();
    passingGroup.clearLayers();
    boundsRef.current = null;
    if (!liveData) return;

    const coords = liveData.rail_path.path_coordinates || [];
    const splitIdx = Math.max(0, Math.min(coords.length - 1, liveData.position.split_vertex_index || 0));
    const allLatLngs: L.LatLngExpression[] = [];

    if (coords.length >= 2) {
      L.polyline(coords, {
        color: '#ffffff',
        weight: 6.5,
        opacity: 0.9,
        lineJoin: 'round',
        lineCap: 'round'
      }).addTo(corridorGroup);

      if (liveData.position.phase === 'COMPLETED') {
        L.polyline(coords, {
          color: '#059669',
          weight: 4,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(corridorGroup);
      } else {
        if (splitIdx >= 1 || liveData.position.progress_percent > 0) {
          const completedCoords = coords.slice(0, splitIdx + 1);
          if (liveData.position.current_coordinate) {
            completedCoords.push(liveData.position.current_coordinate);
          }
          if (completedCoords.length >= 2) {
            const completedLine = L.polyline(completedCoords, {
              color: '#059669',
              weight: 4,
              opacity: 0.95,
              lineJoin: 'round',
              lineCap: 'round'
            }).addTo(corridorGroup);
            animatePolylineDraw(completedLine, 680);
          }
        }

        const remainingCoords =
          liveData.position.current_coordinate && splitIdx < coords.length - 1
            ? [liveData.position.current_coordinate, ...coords.slice(splitIdx + 1)]
            : coords.slice(splitIdx);
        if (remainingCoords.length >= 2) {
          const remainingLine = L.polyline(remainingCoords, {
            color: '#e3c28d',
            weight: 3.5,
            opacity: 0.92,
            dashArray: liveData.position.phase === 'NOT_YET_DEPARTED' ? '6 6' : undefined,
            lineJoin: 'round',
            lineCap: 'round'
          }).addTo(corridorGroup);
          if (liveData.position.phase !== 'NOT_YET_DEPARTED') {
            animatePolylineDraw(remainingLine, 780);
          }
        }
      }

      coords.forEach((pt) => allLatLngs.push(pt));
    }

    liveData.position.stop_states.forEach((st, idx) => {
      if (st.latitude === null || st.longitude === null) return;
      const pos: [number, number] = [st.latitude, st.longitude];
      allLatLngs.push(pos);

      const isOrigin = idx === 0;
      const isDest = idx === liveData.position.stop_states.length - 1;
      const fillColor =
        st.state === 'CURRENT'
          ? '#d97706'
          : isOrigin
            ? '#15803d'
            : isDest
              ? '#b91c1c'
              : st.state === 'PASSED'
                ? '#059669'
                : '#ffffff';
      const strokeColor =
        isOrigin || isDest || st.state === 'CURRENT'
          ? '#ffffff'
          : st.state === 'PASSED'
            ? '#047857'
            : '#e3c28d';

      const marker = L.circleMarker(pos, {
        radius: isOrigin || isDest || st.state === 'CURRENT' ? 7.5 : 4.5,
        fillColor,
        color: strokeColor,
        weight: isOrigin || isDest || st.state === 'CURRENT' ? 2.5 : 2,
        fillOpacity: 1
      }).addTo(corridorGroup);

      marker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:190px;font-size:12px;color:#f5f3ef;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#e3c28d;font-weight:600;">
            ${st.code} · ${st.state}
          </div>
          <div style="font-weight:600;margin-top:2px;">${st.name}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:rgba(245,243,239,0.68);margin-top:4px;">
            Arr: ${st.arr || '--'} · Dep: ${st.dep || '--'}${st.halt !== null ? ` · Halt ${st.halt}m` : ''}
          </div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:rgba(245,243,239,0.52);margin-top:3px;">
            ${st.latitude.toFixed(5)}°N, ${st.longitude.toFixed(5)}°E · Day +${st.day}
          </div>
        </div>`
      );

      if (isOrigin || isDest) {
        marker.bindTooltip(`${st.code} · ${st.name}`, {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'railgrid-leaflet-label'
        });
      } else {
        marker.bindTooltip(
          `${st.code} · ${st.name} (${st.arr || st.dep || '--'}) · ${st.state}`,
          { direction: 'top', offset: [0, -6] }
        );
      }

      marker.on('dblclick', () => onInspectStation(st.code));
    });

    if (liveData.position.current_coordinate) {
      const [tLat, tLng] = liveData.position.current_coordinate;
      allLatLngs.push([tLat, tLng]);
      const trainIcon = L.divIcon({
        className: 'railgrid-live-train-icon',
        html: `<div class="rg-live-beacon-wrap"><span class="rg-live-beacon-ring"></span><div style="position:relative;background:#111217;color:#f5f3ef;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;border:1.5px solid #e3c28d;box-shadow:0 6px 18px rgba(0,0,0,0.75);white-space:nowrap;display:inline-flex;align-items:center;gap:4px;"><span>${liveData.train.train_number}</span></div></div>`,
        iconSize: [70, 28],
        iconAnchor: [35, 14]
      });
      const activeMarker = L.marker([tLat, tLng], { icon: trainIcon, zIndexOffset: 900 }).addTo(corridorGroup);
      activeMarker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;font-size:12px;min-width:190px;color:#f5f3ef;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#e3c28d;font-weight:600;">
            ${liveData.train.train_number} · ${liveData.tracking_mode === 'LIVE_API_TRACKING' ? 'EXTERNAL LIVE API' : 'SCHEDULED IST SIMULATION'}
          </div>
          <div style="font-weight:600;margin-top:2px;">${liveData.train.train_name}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:rgba(245,243,239,0.68);margin-top:4px;">
            ${formatPhaseLabel(liveData.position.phase)} · ${liveData.position.progress_percent}%
          </div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:rgba(245,243,239,0.52);margin-top:2px;">
            ${tLat.toFixed(5)}°N, ${tLng.toFixed(5)}°E
          </div>
        </div>`
      );
    }

    if (showPassingNodes && liveData.rail_path.passing_stations.length > 0) {
      liveData.rail_path.passing_stations.forEach((ps) => {
        const pm = L.circleMarker([ps.latitude, ps.longitude], {
          radius: 3,
          fillColor: '#131419',
          color: '#64748b',
          weight: 1.5,
          fillOpacity: 0.9
        }).addTo(passingGroup);
        pm.bindTooltip(`${ps.code} ${ps.name} — Passing Through (${ps.section})`, {
          direction: 'top',
          offset: [0, -4]
        });
      });
    }

    if (allLatLngs.length > 0) {
      const bounds = L.latLngBounds(allLatLngs);
      boundsRef.current = bounds;
      const trainKey = `${liveData.train.train_number}-${liveData.start_day_offset}`;
      if (hasFittedTrainRef.current !== trainKey) {
        hasFittedTrainRef.current = trainKey;
        fitBoundsSmooth(map, bounds, { padding: [44, 44], maxZoom: 12 });
      }
    }
  }, [liveData, showPassingNodes, onInspectStation]);

  // Highlight hovered stop from timeline table
  useEffect(() => {
    const hoverGroup = hoverLayerRef.current;
    if (!hoverGroup) return;
    hoverGroup.clearLayers();
    if (!hoveredStationCode || !liveData) return;

    const targetUpper = hoveredStationCode.toUpperCase();
    const match = liveData.position.stop_states.find(
      (s) => s.code.toUpperCase() === targetUpper && s.latitude !== null && s.longitude !== null
    );
    if (match && match.latitude !== null && match.longitude !== null) {
      L.circleMarker([match.latitude, match.longitude], {
        radius: 12,
        color: '#e3c28d',
        weight: 2.2,
        dashArray: '4, 3',
        fillColor: '#e3c28d',
        fillOpacity: 0.22
      }).addTo(hoverGroup);
    }
  }, [hoveredStationCode, liveData]);

  // Render Mode 2 Device GPS Marker & Snap Vector
  useEffect(() => {
    const gpsGroup = gpsLayerRef.current;
    if (!gpsGroup) return;
    gpsGroup.clearLayers();
    if (!gpsData) return;

    const rawPt: [number, number] = [gpsData.raw_gps.latitude, gpsData.raw_gps.longitude];
    const snapPt: [number, number] = gpsData.snapped_coordinate;

    L.polyline([rawPt, snapPt], {
      color: '#d97706',
      weight: 2,
      dashArray: '5 5',
      opacity: 0.9
    }).addTo(gpsGroup);

    L.circleMarker(snapPt, {
      radius: 6,
      fillColor: '#d97706',
      color: '#ffffff',
      weight: 2,
      fillOpacity: 1
    })
      .bindTooltip(`Snapped Corridor Position (${gpsData.progress_percent}% · ${gpsData.off_track_km} km offset)`, {
        direction: 'top'
      })
      .addTo(gpsGroup);

    L.circleMarker(rawPt, {
      radius: 7,
      fillColor: '#0284c7',
      color: '#ffffff',
      weight: 2.5,
      fillOpacity: 1
    })
      .bindTooltip(
        `Your Device GPS (${rawPt[0].toFixed(4)}°N, ${rawPt[1].toFixed(4)}°E${gpsData.gps_speed_kmh !== null ? ` · ${gpsData.gps_speed_kmh} km/h` : ''})`,
        { direction: 'top' }
      )
      .addTo(gpsGroup);
  }, [gpsData]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputTrain.trim();
    if (!cleaned) return;
    hasFittedTrainRef.current = null;
    setActiveTrainNumber(cleaned);
  };

  const handleSelectQuickTrain = (num: string) => {
    setInputTrain(num);
    hasFittedTrainRef.current = null;
    setActiveTrainNumber(num);
  };

  const centerOnActiveTrain = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const coord = gpsData?.snapped_coordinate || liveData?.position.current_coordinate;
    if (coord) {
      map.invalidateSize({ animate: false });
      map.setView(coord, Math.max(map.getZoom(), 9), { animate: true });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="pb-4 border-b border-white/[0.10] flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#f5f3ef]">
            Train Position Tracker
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#f5f3ef]/68 max-w-3xl leading-relaxed">
            Compares three distinct position modes: Scheduled IST Timetable Simulation, On-Board Device GPS Snap,
            and an optional External Live Delay API proxy with direct NTES verification. Zero fabricated delays.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#f5f3ef]/68">
          <Clock className="w-4 h-4 text-[#f5f3ef]/45" />
          <span>IST (Asia/Kolkata):</span>
          <span className="text-sm font-semibold text-[#f5f3ef]">{istClock}</span>
        </div>
      </div>

      {/* Search & Departure Day Toolbar */}
      <SurfacePrimary as="form" onSubmit={handleTrackSubmit} className="rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="tracker-train-input" className="block text-xs font-medium text-[#f5f3ef]/68 mb-1">
              Train Number
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#f5f3ef]/38 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="tracker-train-input"
                type="text"
                value={inputTrain}
                onChange={(e) => setInputTrain(e.target.value)}
                placeholder="Enter 5-digit train number"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-black/45 text-[#f5f3ef] border border-white/[0.12] rounded-md focus:outline-none focus:border-[#e3c28d]/60"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#f5f3ef]/68 mb-1">Origin Departure Day</span>
            <div role="group" aria-label="Origin departure day offset" className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-full">
              {(
                [
                  [0, 'Today'],
                  [1, 'Yesterday'],
                  [2, '2 Days Ago']
                ] as const
              ).map(([offset, label]) => (
                <button
                  key={offset}
                  type="button"
                  aria-pressed={startDay === offset}
                  onClick={() => setStartDay(offset)}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    startDay === offset
                      ? 'bg-[#f3f0e8] text-[#17161a]'
                      : 'text-[#f5f3ef]/68 hover:text-[#f5f3ef]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Radio className="w-3.5 h-3.5" />
            {loading ? 'Loading...' : 'Track Train'}
          </button>

          <button
            type="button"
            onClick={() => fetchLiveStatus(activeTrainNumber, startDay, false)}
            disabled={loading || !activeTrainNumber.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-black/45 text-[#f5f3ef]/80 border border-white/[0.12] rounded-md hover:bg-white/[0.04] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.07] text-xs">
          <span className="text-[#f5f3ef]/45 mr-1">Sample Services:</span>
          {QUICK_TRACK_TRAINS.map((qt) => (
            <button
              key={qt.num}
              type="button"
              onClick={() => handleSelectQuickTrain(qt.num)}
              className={`px-2.5 py-1 font-mono text-[11px] rounded transition-colors whitespace-nowrap ${
                activeTrainNumber === qt.num
                  ? 'bg-[#f3f0e8] text-[#17161a]'
                  : 'bg-white/[0.06] text-[#f5f3ef]/80 hover:bg-white/[0.12]'
              }`}
            >
              {qt.label}
            </button>
          ))}
        </div>
      </SurfacePrimary>

      {error && (
        <StatusBanner variant="danger" title="Tracking Query Error">
          {error}
        </StatusBanner>
      )}

      {!activeTrainNumber.trim() && !loading && (
        <SurfaceSecondary className="rounded-2xl p-5 text-xs sm:text-sm text-[#f5f3ef]/68 flex flex-wrap items-center justify-between gap-2">
          <span>
            Enter a train number above or pick a sample service to inspect its simulated IST timetable position, snap device GPS, or check external NTES verification.
          </span>
        </SurfaceSecondary>
      )}

      {liveData && (
        <>
          {/* Train Identity Banner */}
          <SurfaceSecondary className="rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#f5f3ef]/55">
                <button
                  type="button"
                  onClick={() => {
                    const num = liveData.train.train_number;
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(num).catch(() => {});
                    }
                    setCopiedTrain(num);
                    toast.success(`Copied train ${num}`);
                    setTimeout(() => setCopiedTrain((prev) => (prev === num ? null : prev)), 1500);
                  }}
                  title="Copy train number"
                  className="inline-flex items-center gap-1 font-semibold text-[#e3c28d] hover:underline cursor-pointer"
                >
                  <span>{liveData.train.train_number}</span>
                  {copiedTrain === liveData.train.train_number ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-65" />
                  )}
                </button>
                <span aria-hidden="true">·</span>
                <span>{liveData.train.train_type}</span>
                <span aria-hidden="true">·</span>
                <span className={liveData.train.train_status === 'ACTIVE' ? 'text-emerald-400 font-medium' : 'text-[#e3c28d]'}>
                  {liveData.train.train_status} ({liveData.train.verification_status})
                </span>
              </div>
              <h2 className="mt-1 font-serif text-xl font-normal tracking-tight text-[#f5f3ef]">
                {liveData.train.train_name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#f5f3ef]/68">
                <span>
                  {liveData.train.origin_code} ({liveData.train.origin_name}) → {liveData.train.destination_code} ({liveData.train.destination_name})
                </span>
                {liveData.train.total_distance_km && <span>{liveData.train.total_distance_km} km</span>}
                {liveData.train.total_travel_mins && <span>{formatMinutes(liveData.train.total_travel_mins)}</span>}
              </div>
              <div className="mt-2">
                <OperatingDaysStrip
                  operatingDays={liveData.train.operating_days}
                  operatingDaysStatus={liveData.train.operating_days_status}
                  frequencyHint={liveData.train.frequency_hint}
                  showSourceLabel
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onInspectTrain(liveData.train.train_number)}
                className="px-3 py-1.5 text-xs font-medium bg-black/45 text-[#f5f3ef]/80 border border-white/[0.12] rounded-md hover:border-[#e3c28d]/60 hover:text-[#e3c28d] transition-colors whitespace-nowrap"
              >
                Full Timetable &amp; Fares
              </button>
              <a
                href={liveData.ntes_verify_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hg-paper-cta rounded-full transition-colors whitespace-nowrap"
              >
                Verify on Official NTES
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </SurfaceSecondary>

          {/* Honest Telemetry Mode Disclosure */}
          {liveData.tracking_mode !== 'LIVE_API_TRACKING' ? (
            <StatusBanner variant="warning" title="Simulated Timetable IST Mode (No External Live Telemetry)">
              {liveData.simulation_notice ||
                'External live delay API credentials are not configured on this server. Mode 1 displays timetable-interpolated IST progress from published schedules — not real-time GPS or NTES telemetry.'}
            </StatusBanner>
          ) : (
            <StatusBanner variant="success" title="External Live Delay API Active">
              Live upstream delay telemetry is actively applied to timetable offsets and map position.
            </StatusBanner>
          )}

          <LiveTelemetryCards
            trackingMode={liveData.tracking_mode}
            position={liveData.position}
            vertexCount={liveData.rail_path.vertex_count}
            liveApi={liveData.live_api}
            ntesVerifyUrl={liveData.ntes_verify_url}
            gpsActive={gpsActive}
            gpsStatusText={gpsStatusText || ''}
            gpsError={gpsError}
            gpsData={gpsData}
            onStartGps={startGpsWatch}
            onStopGps={stopGpsWatch}
            formatPhaseLabel={formatPhaseLabel}
          />
        </>
      )}

      {/* Mobile Map vs Timeline Switcher */}
      {liveData && (
        <div className="md:hidden flex items-center justify-between gap-2">
          <span className="text-xs text-[#f5f3ef]/55">Layout View</span>
          <div className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.10]">
            {(
              [
                { id: 'all', label: 'Both', icon: Layers },
                { id: 'map', label: 'Map', icon: MapIcon },
                { id: 'timeline', label: 'Timeline', icon: List }
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mobilePane === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMobilePane(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-[#f3f0e8] text-[#17161a]' : 'text-[#f5f3ef]/70 hover:text-[#f5f3ef]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Corridor Leaflet Map */}
      <SurfaceSecondary
        as="section"
        className={`rounded-2xl overflow-hidden ${mobilePane === 'timeline' && liveData ? 'hidden md:block' : 'block'}`}
      >
        <div className="px-4 py-3 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {liveData ? (
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="font-semibold text-[#f5f3ef]">
                  Timetable Corridor Map · {liveData.train.train_number}
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#f5f3ef]/62">
                  {liveData.rail_path.vertex_count} vertices · {liveData.rail_path.stops.length} halts
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#f5f3ef]/55">Path: {liveData.rail_path.geometry_source}</span>
              </div>
            ) : (
              <div className="text-xs font-mono text-[#f5f3ef]/55">
                Timetable Corridor Map · Select a train above to render its station-to-station path
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <ObsidianMapLayerButton active={showIndiaBorders} onClick={() => setShowIndiaBorders((v) => !v)}>
              <MapIcon className="w-3.5 h-3.5" />
              States (36)
            </ObsidianMapLayerButton>
            <ObsidianMapLayerButton active={showDistrictBorders} onClick={() => setShowDistrictBorders((v) => !v)}>
              <Grid2x2 className="w-3.5 h-3.5" />
              Districts (737)
            </ObsidianMapLayerButton>
            <ObsidianMapLayerButton active={showRailTiles} onClick={() => setShowRailTiles((v) => !v)}>
              <Layers className="w-3.5 h-3.5" />
              Network Links
            </ObsidianMapLayerButton>
            <ObsidianMapLayerButton
              active={showPassingNodes}
              accent
              disabled={!liveData || liveData.rail_path.passing_stations.length === 0}
              onClick={() => setShowPassingNodes((v) => !v)}
            >
              {showPassingNodes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              Passing-Through ({liveData?.rail_path.passing_stations.length ?? 0})
            </ObsidianMapLayerButton>
          </div>
        </div>

        <div className="relative h-[440px] w-full bg-[#0e0f13]">
          <div ref={mapContainerRef} className="h-full w-full z-0" />
          <ObsidianMapZoomHud
            onZoomIn={() => mapInstanceRef.current?.zoomIn()}
            onZoomOut={() => mapInstanceRef.current?.zoomOut()}
            onReset={() => {
              if (mapInstanceRef.current && boundsRef.current) {
                fitBoundsSmooth(mapInstanceRef.current, boundsRef.current, { padding: [44, 44], maxZoom: 12 });
              }
            }}
            resetLabel="Fit corridor to view"
            onCenterTarget={centerOnActiveTrain}
            centerDisabled={!liveData}
            centerLabel="Center on active train"
          />
          {loading && (
            <div className="absolute inset-0 z-10 bg-[#08080a]/75 backdrop-blur-sm flex items-center justify-center text-xs font-medium text-[#f5f3ef]/80">
              Tracing timetable-reconstructed path &amp; IST schedule position...
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.10] bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-xs text-[#f5f3ef]/62">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Traversed Segment
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#e3c28d] inline-block" /> Remaining Segment
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f08a6b] inline-block" /> Active Halt / GPS Snap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Device GPS Fix
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#f5f3ef]/50">
            Timetable-reconstructed corridor (physical_track_verified: false) · Double-click station marker to inspect
          </span>
        </div>
      </SurfaceSecondary>

      {liveData && (
        <SurfaceSecondary
          as="section"
          className={`rounded-2xl overflow-hidden ${mobilePane === 'map' ? 'hidden md:block' : 'block'}`}
        >
          <div className="px-4 py-3 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-normal tracking-tight text-[#f5f3ef]">
                Scheduled Station Progress Timeline ({liveData.position.stop_states.length} Halts)
              </h3>
              <p className="text-xs text-[#f5f3ef]/55">
                Evaluated against IST {liveData.position.ist.time_ist} (Departure Day Offset: +{liveData.start_day_offset}d). Hover row to locate on map, click to open Station Master.
              </p>
            </div>
            <span className="font-mono text-xs text-[#f5f3ef]/55 tabular-nums">
              {liveData.position.stop_states.filter((s) => s.state === 'PASSED').length} / {liveData.position.stop_states.length} passed
            </span>
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#14151b] z-10 border-b border-white/[0.10] text-[#f5f3ef]/55">
                <tr>
                  <th className="py-2 px-3.5">#</th>
                  <th className="py-2 px-3.5">Station</th>
                  <th className="py-2 px-3.5">Arr (IST)</th>
                  <th className="py-2 px-3.5">Dep (IST)</th>
                  <th className="py-2 px-3.5 text-right">Halt</th>
                  <th className="py-2 px-3.5 text-right">Day</th>
                  <th className="py-2 px-3.5">Schedule State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]" onMouseLeave={() => setHoveredStationCode(null)}>
                {liveData.position.stop_states.map((st, idx) => (
                  <tr
                    key={`${idx}-${st.code}`}
                    onMouseEnter={() => setHoveredStationCode(st.code)}
                    className={
                      st.state === 'CURRENT' || st.state === 'NEXT'
                        ? 'bg-[#e3c28d]/[0.09] hover:bg-[#e3c28d]/[0.12]'
                        : st.state === 'PASSED'
                          ? 'bg-white/[0.02] text-[#f5f3ef]/55 hover:bg-white/[0.03]'
                          : 'hover:bg-white/[0.03]'
                    }
                  >
                    <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/45">{idx + 1}</td>
                    <td className="py-2 px-3.5">
                      <button
                        type="button"
                        onClick={() => onInspectStation(st.code)}
                        className="inline-flex items-center gap-1.5 text-left hover:text-[#e3c28d]"
                      >
                        <span className="font-mono font-semibold text-[#e3c28d]">{st.code}</span>
                        <span className="font-medium text-[#f5f3ef]">{st.name}</span>
                      </button>
                    </td>
                    <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/90">{st.arr || '--'}</td>
                    <td className="py-2 px-3.5 font-mono tabular-nums text-[#f5f3ef]/90">{st.dep || '--'}</td>
                    <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                      {st.halt !== null ? `${st.halt}m` : '--'}
                    </td>
                    <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#f5f3ef]/62">
                      +{st.day}
                    </td>
                    <td className="py-2 px-3.5 font-mono text-[11px] whitespace-nowrap">
                      <span
                        className={
                          st.state === 'CURRENT' || st.state === 'NEXT'
                            ? 'text-[#e3c28d] font-semibold'
                            : st.state === 'PASSED'
                              ? 'text-emerald-400'
                              : 'text-[#f5f3ef]/55'
                        }
                      >
                        {st.state === 'CURRENT'
                          ? 'AT HALT'
                          : st.state === 'NEXT'
                            ? 'NEXT HALT'
                            : st.state === 'PASSED'
                              ? 'PASSED'
                              : 'UPCOMING'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SurfaceSecondary>
      )}
    </div>
  );
};
